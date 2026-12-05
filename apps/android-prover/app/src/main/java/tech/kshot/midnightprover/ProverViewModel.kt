package tech.kshot.midnightprover

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class HealthKind { UNKNOWN, CHECKING, ONLINE, BUSY, NOT_READY, WRONG_VERSION, TIMEOUT, UNENCRYPTED, OFFLINE, ERROR }

/** What the server card shows. Derived purely from a [ServerStatus]. */
data class ServerHealth(
    val kind: HealthKind = HealthKind.UNKNOWN,
    val status: ServerStatus? = null,
    val attempt: Int = 0,
    val maxAttempts: Int = 0
) {
    val headline: String get() = when (kind) {
        HealthKind.UNKNOWN -> "Not checked yet"
        HealthKind.CHECKING -> if (attempt <= 1) "Checking proof server…" else "Retrying ($attempt of $maxAttempts)…"
        HealthKind.ONLINE -> "Proof server online"
        HealthKind.BUSY -> "Proof server busy"
        HealthKind.NOT_READY -> "Server not ready"
        HealthKind.WRONG_VERSION -> "Unexpected server version"
        HealthKind.TIMEOUT -> "The proof server timed out"
        HealthKind.UNENCRYPTED -> "Server is not using https"
        HealthKind.OFFLINE -> "Proof server offline"
        HealthKind.ERROR -> status?.failure?.title ?: "Server error"
    }

    val canProve: Boolean get() = kind == HealthKind.ONLINE || kind == HealthKind.WRONG_VERSION ||
        kind == HealthKind.NOT_READY || kind == HealthKind.BUSY

    companion object {
        fun from(s: ServerStatus, baseUrl: String = ""): ServerHealth = ServerHealth(
            kind = when {
                s.failure is ProveException.Timeout -> HealthKind.TIMEOUT
                !s.reachable -> HealthKind.OFFLINE
                s.failure != null -> HealthKind.ERROR
                s.readyStatus == "busy" -> HealthKind.BUSY
                !s.ready -> HealthKind.NOT_READY
                !s.versionMatches -> HealthKind.WRONG_VERSION
                baseUrl.isNotEmpty() && !ProofJobInput.isLocalhost(baseUrl) &&
                    (runCatching { java.net.URI(baseUrl).scheme }.getOrNull()?.lowercase() != "https") ->
                    HealthKind.UNENCRYPTED
                else -> HealthKind.ONLINE
            },
            status = s
        )
    }
}

data class ProverUiState(
    val settings: ProverSettings = ProverSettings(),
    val health: ServerHealth = ServerHealth(),
    val draft: String = "",
    val urlDraft: String = ProofJobInput.DEFAULT_BASE_URL,
    val session: ProveSession = ProveSession(),
    val history: List<JobRecord> = emptyList(),
    val importMessage: String = ""
) {
    val draftError: String? get() = if (draft.isBlank()) null else ProofJobInput.validationError(draft)
    val draftInfo: PayloadInfo? get() = PayloadInspector.inspectHex(draft)
    val urlError: String?
        get() = if (BuildConfig.MAINNET_CANDIDATE) ProofJobInput.mainnetBaseUrlError(urlDraft)
        else ProofJobInput.baseUrlError(urlDraft, settings.allowOffPhone)
    val offPhone: Boolean get() = !ProofJobInput.isLocalhost(settings.baseUrl)
    val urlDirty: Boolean get() = ProofJobInput.normaliseBaseUrl(urlDraft) != settings.baseUrl
}

/**
 * Screen state. Proof jobs live in the app-scoped [ProveEngine]; this holds
 * the editor draft (in [SavedStateHandle], so it survives process death),
 * server health with retry/backoff, and settings.
 */
class ProverViewModel(app: Application, private val saved: SavedStateHandle) : AndroidViewModel(app) {
    private val graph = app as ProverApplication
    private val store = graph.store
    private val engine = graph.engine

    private val local = MutableStateFlow(
        LocalState(
            settings = store.loadSettings(),
            draft = if (BuildConfig.MAINNET_CANDIDATE) "" else saved.get<String>(KEY_DRAFT) ?: "",
            urlDraft = saved.get<String>(KEY_URL_DRAFT) ?: store.loadSettings().baseUrl
        )
    )

    val state: StateFlow<ProverUiState> = combine(local, engine.session, engine.history) { l, s, h ->
        ProverUiState(l.settings, l.health, l.draft, l.urlDraft, s, h, l.importMessage)
    }.stateIn(viewModelScope, SharingStarted.Eagerly, ProverUiState())

    private var healthJob: Job? = null
    private var documentImport: Job? = null

    init {
        if (local.value.settings.onboardingDone) checkServer()
    }

    private data class LocalState(
        val settings: ProverSettings,
        val health: ServerHealth = ServerHealth(),
        val draft: String = "",
        val urlDraft: String = "",
        val importMessage: String = ""
    )

    private fun timeouts() = clientTimeoutsFor(local.value.settings.proveTimeoutMinutes)

    // ---- Draft / import ----
    fun onDraftChange(text: String) {
        if (engine.session.value.isRunning) return
        documentImport?.cancel()
        documentImport = null
        local.update { it.copy(draft = text, importMessage = "") }
        saved[KEY_DRAFT] = if (BuildConfig.MAINNET_CANDIDATE) null else savedDraft(text)
    }

    /** Imports bytes from a file/share: raw proving payloads become hex; hex text is kept. */
    fun importPayload(bytes: ByteArray, source: String) {
        if (engine.session.value.isRunning) return
        val (hex, message) = importedPayload(bytes, source)
        onDraftChange(hex)
        local.update { it.copy(importMessage = message) }
    }

    fun importFailed(message: String) {
        local.update { it.copy(importMessage = message) }
    }

    fun importDocument(uri: Uri, source: String) {
        if (engine.session.value.isRunning) return
        // Only content:// documents are read. A file:// URI from another app could point at this
        // app's own private files (shared_prefs, drafts), so it is refused here as well as in the manifest.
        if (!isImportableUriScheme(uri.scheme)) {
            importFailed("That file from $source can't be opened. Share or open it from a file manager that hands over a content:// file.")
            return
        }
        documentImport?.cancel()
        local.update { it.copy(importMessage = "Reading $source…") }
        documentImport = viewModelScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    graph.contentResolver.openInputStream(uri)?.use {
                        it.readNBytesCompat(MainActivity.MAX_IMPORT_BYTES + 1)
                    }
                }
            }
            documentImport = null
            when (val outcome = importReadOutcome(result, source)) {
                is ImportReadOutcome.Failed -> importFailed(outcome.message)
                is ImportReadOutcome.Ready -> importPayload(outcome.bytes, source)
            }
        }
    }

    fun loadSample() {
        if (BuildConfig.MAINNET_CANDIDATE) return
        val bytes = getApplication<Application>().assets.open(SAMPLE_ASSET).use { it.readBytes() }
        importPayload(bytes, "the bundled sample")
        local.update { it.copy(importMessage = "Loaded the sample DUST-spend payload (captured on a local devnet, not testnet or mainnet). Proving it tests your server end to end.") }
    }

    fun clearDraft() = onDraftChange("")

    // ---- Proving ----
    /** Proves the draft; on a retry with an empty draft, re-proves the last job's payload. */
    fun prove() {
        val resolved = proveDraft(local.value.draft, engine.session.value.payloadHex)
        if (resolved != local.value.draft) onDraftChange(resolved)
        val started = engine.start(local.value.draft, local.value.settings.baseUrl, timeouts())
        if (started) {
            documentImport?.let {
                it.cancel()
                documentImport = null
                local.update { state -> state.copy(importMessage = "") }
            }
            ProveService.start(getApplication())
        }
    }

    fun cancelProve() = engine.cancel()
    fun dismissResult() = engine.dismiss()
    fun startNewJob() {
        if (engine.session.value.isRunning) return
        clearDraft()
        engine.dismiss()
    }

    fun clearHistory() = engine.clearHistory()

    // ---- Server ----
    fun checkServer() {
        healthJob?.cancel()
        val client = ProofServerClient(local.value.settings.baseUrl, timeouts())
        healthJob = viewModelScope.launch {
            val policy = RetryPolicy()
            val status = client.statusWithRetry(policy) { attempt, _ ->
                local.update { it.copy(health = ServerHealth(HealthKind.CHECKING, it.health.status, attempt, policy.maxAttempts)) }
            }
            local.update { it.copy(health = ServerHealth.from(status, local.value.settings.baseUrl)) }
        }
    }

    fun onUrlDraftChange(text: String) {
        if (engine.session.value.isRunning) return
        local.update { it.copy(urlDraft = text) }
        saved[KEY_URL_DRAFT] = text
    }

    /** Commits the URL draft if valid. Returns false (and keeps the draft) when invalid. */
    fun saveUrl(): Boolean {
        val current = local.value
        if (BuildConfig.MAINNET_CANDIDATE && ProofJobInput.mainnetBaseUrlError(current.urlDraft) != null) {
            return false
        }
        val decision = saveUrlDecision(
            current.urlDraft,
            current.settings.allowOffPhone,
            engine.session.value.isRunning
        )
        if (decision !is SaveUrlDecision.Commit) return false
        val url = decision.url
        updateSettings { it.copy(baseUrl = url) }
        local.update { it.copy(urlDraft = url, health = ServerHealth()) }
        saved[KEY_URL_DRAFT] = url
        checkServer()
        return true
    }

    fun resetUrl() {
        onUrlDraftChange(ProofJobInput.DEFAULT_BASE_URL)
        saveUrl()
    }

    // ---- Settings ----
    fun updateSettings(f: (ProverSettings) -> ProverSettings) {
        val next = f(local.value.settings)
        store.saveSettings(next)
        local.update { it.copy(settings = next) }
    }

    fun setProveTimeout(minutes: Int) = updateSettings { it.copy(proveTimeoutMinutes = clampedProveTimeoutMinutes(minutes)) }
    fun setReduceMotion(on: Boolean) = updateSettings { it.copy(reduceMotion = on) }
    fun setKeepScreenOn(on: Boolean) = updateSettings { it.copy(keepScreenOn = on) }
    fun setPrivacyCloak(on: Boolean) = updateSettings { it.copy(privacyCloak = on) }

    /** P0-5 opt-in. Turning it off snaps the server back to this phone. */
    fun setAllowOffPhone(on: Boolean) {
        if (BuildConfig.MAINNET_CANDIDATE) return
        when (allowOffPhoneDecision(on, local.value.settings.baseUrl, engine.session.value.isRunning)) {
            AllowOffPhoneDecision.Ignored -> return
            AllowOffPhoneDecision.Keep -> updateSettings { it.copy(allowOffPhone = on) }
            AllowOffPhoneDecision.SnapBack -> {
                updateSettings { it.copy(allowOffPhone = on) }
                resetUrl()
            }
        }
    }

    /** One quiet status read (no "checking" flicker) for periodic refresh. */
    fun refreshQuietly() {
        if (healthJob?.isActive == true || engine.session.value.isRunning) return
        val client = ProofServerClient(local.value.settings.baseUrl, timeouts())
        healthJob = viewModelScope.launch {
            val status = client.status()
            local.update { it.copy(health = ServerHealth.from(status, local.value.settings.baseUrl)) }
        }
    }

    fun finishOnboarding() {
        updateSettings { it.copy(onboardingDone = true) }
        checkServer()
    }

    fun reopenOnboarding() = updateSettings { it.copy(onboardingDone = false) }

    companion object {
        const val KEY_DRAFT = "draft"
        const val KEY_URL_DRAFT = "urlDraft"
        const val MAX_SAVED_DRAFT = 200_000
        const val SAMPLE_ASSET = "sample-dust-spend-payload.hex"
    }
}

/** What committing the server-URL draft becomes: the normalised URL to commit, or a refusal. */
internal sealed interface SaveUrlDecision {
    data object Invalid : SaveUrlDecision
    data object Running : SaveUrlDecision
    data class Commit(val url: String) : SaveUrlDecision
}

/**
 * The decision behind [ProverViewModel.saveUrl], in the pre-extraction
 * order: an invalid draft is refused first (checked before the running
 * case — a job in flight must not mask a bad address the user typed),
 * a valid draft is refused while a proof is running, and anything else
 * commits the draft's normalised form (scheme added when missing,
 * trailing slash dropped, host lower-cased, path/query/fragment already
 * refused by the validity check). Pure so the JVM tests can pin it
 * (CLAUDE-AP-26).
 */
internal fun saveUrlDecision(draft: String, allowOffPhone: Boolean, isRunning: Boolean): SaveUrlDecision {
    if (ProofJobInput.baseUrlError(draft, allowOffPhone) != null) return SaveUrlDecision.Invalid
    if (isRunning) return SaveUrlDecision.Running
    return SaveUrlDecision.Commit(ProofJobInput.normaliseBaseUrl(draft))
}

/** What toggling the off-phone opt-in becomes. */
internal enum class AllowOffPhoneDecision { Ignored, Keep, SnapBack }

/**
 * The decision behind [ProverViewModel.setAllowOffPhone], in the
 * pre-extraction order: while a proof is running the toggle is ignored
 * entirely (no settings write at all); turning the opt-in ON never
 * moves the server; turning it OFF keeps an on-phone (loopback) server
 * as-is but snaps an off-phone server back to the loopback default, so
 * private inputs cannot keep flowing off the phone after the opt-in is
 * withdrawn. Pure so the JVM tests can pin it (CLAUDE-AP-27).
 */
internal fun allowOffPhoneDecision(on: Boolean, currentBaseUrl: String, isRunning: Boolean): AllowOffPhoneDecision = when {
    isRunning -> AllowOffPhoneDecision.Ignored
    !on && !ProofJobInput.isLocalhost(currentBaseUrl) -> AllowOffPhoneDecision.SnapBack
    else -> AllowOffPhoneDecision.Keep
}

/**
 * What pressing Prove actually proves, in the pre-extraction order: a
 * blank draft (empty or whitespace-only — the editor may hold stray
 * whitespace from an import) falls back to the last job's payload, so
 * a retry after a result re-proves that payload; any non-blank draft
 * is proved exactly as typed, even when a last payload exists; and
 * with no last payload a blank draft stays blank (the engine then
 * refuses it as empty). The last payload counts when it is merely
 * non-empty — a whitespace-only stored payload is restored verbatim.
 * Pure so the JVM tests can pin it (CLAUDE-AP-28).
 */
internal fun proveDraft(draft: String, lastPayloadHex: String): String =
    if (draft.isBlank() && lastPayloadHex.isNotEmpty()) lastPayloadHex else draft

/**
 * What a draft edit leaves in the [SavedStateHandle], in the
 * pre-extraction form: the draft itself, verbatim (no cleaning — the
 * editor's text is what process-death recovery must restore), while
 * it fits the bundle size limit; above [ProverViewModel.MAX_SAVED_DRAFT]
 * chars nothing is saved (null removes the key), so a very large
 * payload survives only in memory and the engine's files and a
 * process death loses the editor copy rather than crashing the save.
 * An empty draft is saved as an empty string, not dropped — clearing
 * the editor is itself a state recovery must honour. Pure so the JVM
 * tests can pin it (CLAUDE-AP-29).
 */
internal fun savedDraft(text: String): String? =
    if (text.length <= ProverViewModel.MAX_SAVED_DRAFT) text else null

/**
 * What a prove-timeout choice becomes, in the pre-extraction form:
 * the chosen minutes clamped into 1..120 — at least one minute (a
 * zero or negative wait would abandon every proof instantly) and at
 * most two hours (the Settings radio choices 5/11/30/60 all sit
 * inside the range, as does the 11-minute default, which sits just
 * above proof server 9.0.2's own 600 s job timeout). Values inside
 * the range pass through verbatim. Pure so the JVM tests can pin it
 * (CLAUDE-AP-30).
 */
internal fun clampedProveTimeoutMinutes(minutes: Int): Int = minutes.coerceIn(1, 120)

/**
 * What a stored prove-timeout becomes for the HTTP client, in the
 * pre-extraction form: the minutes converted to milliseconds as the
 * prove read timeout, with the connect and status-read timeouts left
 * at the [ClientTimeouts] defaults (a slow proof must not make the
 * health check slow to notice a dead server). The conversion itself
 * does not clamp — clamping happens when the choice is made
 * ([clampedProveTimeoutMinutes], CLAUDE-AP-30), so a value already in
 * settings converts exactly. Pure so the JVM tests can pin it
 * (CLAUDE-AP-31).
 */
internal fun clientTimeoutsFor(proveTimeoutMinutes: Int): ClientTimeouts =
    ClientTimeouts(proveReadMs = proveTimeoutMinutes * 60_000)

/** Document imports accept `content://` only; `file://` (and anything else) is refused. */
internal fun isImportableUriScheme(scheme: String?): Boolean = scheme.equals("content", ignoreCase = true)

/** What a finished document read becomes: bytes to import, or the failure message to show. */
internal sealed interface ImportReadOutcome {
    data class Ready(val bytes: ByteArray) : ImportReadOutcome
    data class Failed(val message: String) : ImportReadOutcome
}

/**
 * The decision after a document import's stream read finishes, in the
 * pre-extraction order: a read that threw is "couldn't read" (checked
 * first — a failed read also yields no bytes, so it must win over the
 * null case), a stream that opened to nothing is "couldn't open", a
 * read past the import cap is refused with the cap named in MB, and
 * anything at or under the cap is imported byte for byte. Pure so the
 * JVM tests can pin it (CLAUDE-AP-25).
 */
internal fun importReadOutcome(result: Result<ByteArray?>, source: String): ImportReadOutcome {
    val bytes = result.getOrNull()
    return when {
        result.isFailure -> ImportReadOutcome.Failed("Couldn't read $source.")
        bytes == null -> ImportReadOutcome.Failed("Couldn't open $source.")
        bytes.size > MainActivity.MAX_IMPORT_BYTES -> ImportReadOutcome.Failed(
            "That file from $source is larger than ${MainActivity.MAX_IMPORT_BYTES / (1024 * 1024)} MB, so it wasn't imported."
        )
        else -> ImportReadOutcome.Ready(bytes)
    }
}

/**
 * What an imported byte blob becomes, as (draft hex, user message).
 * Bytes that are themselves valid hex text are kept as hex (cleaned:
 * whitespace and any 0x prefix stripped, lower-cased); anything else is
 * treated as a raw proving payload and hex-encoded byte for byte. The
 * message then follows what can be read from the resulting payload:
 * nothing usable (not even valid hex after the conversion), a payload
 * with the Midnight proving-payload header (named with its size), or a
 * payload without that header (imported, but the server may reject it).
 * Pure so the JVM tests can pin it (CLAUDE-AP-24).
 */
internal fun importedPayload(bytes: ByteArray, source: String): Pair<String, String> {
    val asText = runCatching { String(bytes, Charsets.US_ASCII) }.getOrDefault("")
    val hex = if (ProofJobInput.validationError(asText) == null) ProofJobInput.cleanHex(asText) else HexCodec.bytesToHex(bytes)
    val info = PayloadInspector.inspectHex(hex)
    val message = when {
        info == null -> "Imported from $source, but it isn't a usable payload."
        info.headerOk -> "Imported ${JobHistoryFormat.formatBytes(info.sizeBytes)} from $source."
        else -> "Imported from $source — it doesn't start with a Midnight proving-payload header, so the server may reject it."
    }
    return hex to message
}
