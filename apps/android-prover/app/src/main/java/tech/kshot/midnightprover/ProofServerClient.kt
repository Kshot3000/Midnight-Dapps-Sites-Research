package tech.kshot.midnightprover

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.io.IOException
import java.io.InterruptedIOException
import java.net.ConnectException
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.net.UnknownHostException
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

data class ServerStatus(
    val reachable: Boolean,
    val version: String? = null,
    val proofVersions: String? = null,
    val ready: Boolean = false,
    val readyStatus: String = "",
    val jobsProcessing: Int = 0,
    val jobsPending: Int = 0,
    val jobCapacity: Int? = null,
    val latencyMs: Long? = null,
    val failure: ProveException? = null,
    val checkedAtMillis: Long = System.currentTimeMillis()
) {
    val versionMatches: Boolean get() = version == ProofJobInput.EXPECTED_SERVER_VERSION
    /** Matches the server's own rule: busy, or pending jobs at capacity (Bob P2-22). */
    val queueFull: Boolean get() =
        readyStatus == "busy" || (jobCapacity != null && jobCapacity > 0 && jobsPending >= jobCapacity)
}

/**
 * Ways a request can fail, kept distinct so the UI can give each its own
 * state and advice. [title] is a short headline, [message] the detail.
 */
sealed class ProveException(val title: String, message: String) : Exception(message) {
    /** Nothing answered at the address (server down, wrong URL, no network). */
    class Unreachable(val detail: String) : ProveException("Can't reach the proof server", detail)
    /** The server accepted the connection but did not answer in time. */
    class Timeout(what: String, seconds: Int) :
        ProveException("The proof server timed out", "No answer to $what within $seconds s.")
    /** 429 — the server's job queue is full. */
    class QueueFull : ProveException("Server queue is full", "The proof server refused the job (HTTP 429). Wait for running jobs to finish, then retry.")
    /** 503 — the server reports itself busy/not ready. */
    class Busy : ProveException("Proof server busy", "The proof server reports it is busy (HTTP 503). Retry shortly.")
    /** 400 — the server rejected the payload; carries its own parser message. */
    class Rejected(val serverMessage: String) :
        ProveException("The server rejected this payload", serverMessage.ifBlank { "HTTP 400 with no message." })
    /** 2xx but the body is not a Midnight proof. */
    class BadResponse(detail: String) : ProveException("Unexpected server response", detail)
    /** Any other HTTP failure. */
    class Http(val code: Int, body: String) : ProveException("Server error (HTTP $code)", Copy.errHttp(code, body.take(300).ifBlank { "no message" }))
}

/** Timeouts in milliseconds; prove is long because phone proving is unmeasured. */
data class ClientTimeouts(
    val connectMs: Int = 5_000,
    val statusReadMs: Int = 8_000,
    val proveReadMs: Int = 15 * 60_000
)

/**
 * Client for the official Midnight proof server (9.0.2) HTTP API.
 *
 * Route 3 (CLAUDE-AP-1 verdict): the server runs in a Linux environment on
 * the phone itself and the app talks to it at localhost:6300. The base URL
 * is configurable so the same app can point at a proof server off the phone (https only, opt-in).
 *
 * Protocol (verified live against the real 9.0.2 server, 2026-11-25, and
 * again by GROK-15 with a payload captured from the official hello-world
 * flow): proving is PER-CIRCUIT via POST /prove with a raw binary body — a
 * (proof-preimage-versioned, option(proving-data), option(fr-bls)) tuple —
 * and returns raw proof bytes headed `midnight:proof-versioned:`. The older
 * POST /prove-tx is deprecated ("Midnight.js doesn't use it") and not used.
 *
 * Each request owns its own connection: a status poll can never replace
 * the in-flight prove connection, so [cancelProve] always aborts the right
 * request (a v0.3.1 bug: one shared field meant a status call made during a
 * prove left cancel pointing at nothing).
 */
class ProofServerClient(
    val baseUrl: String,
    private val timeouts: ClientTimeouts = ClientTimeouts()
) {
    @Volatile private var proveConnection: HttpURLConnection? = null

    /** Aborts the in-flight prove, if any. Safe from any thread. */
    fun cancelProve() {
        proveConnection?.disconnect()
    }

    /** One status sweep: /version, /proof-versions, /ready. Never throws. */
    suspend fun status(): ServerStatus = withContext(Dispatchers.IO) {
        val started = System.nanoTime()
        try {
            val version = getText("/version").trim()
            val proofVersions = getText("/proof-versions").trim()
            val (readyCode, readyBody) = getRaw("/ready")
            // Classify /ready errors like every other route (CLAUDE-AP-44,
            // Sol's PR #633 item-4 FAIL): when an error body parses to no
            // ready status at all — a bare 429 or 500 — it may not fall
            // through as a parsed body with no failure attached: 429 is the
            // queue-full state and any other code is an Http failure. When
            // the body DOES carry a ready status (the server's 503 busy
            // report, or a non-2xx answer with diagnostic fields — AP-21),
            // the parsed fields surface and ready stays code-gated below.
            // Error bodies are never carried as text: the status card
            // renders the failure message, and a server body is not the
            // app's text to show (fixed text only).
            val ready = ReadyFields.parse(readyBody)
            if (readyCode !in 200..299 && ready.status.isBlank()) {
                throw if (readyCode == 429) ProveException.QueueFull() else ProveException.Http(readyCode, "")
            }
            ServerStatus(
                reachable = true,
                version = version,
                proofVersions = proofVersions,
                ready = readyCode in 200..299 && ready.status == "ok",
                readyStatus = ready.status.ifBlank { "HTTP $readyCode" },
                jobsProcessing = ready.jobsProcessing,
                jobsPending = ready.jobsPending,
                jobCapacity = ready.jobCapacity,
                latencyMs = (System.nanoTime() - started) / 1_000_000
            )
        } catch (e: ProveException) {
            ServerStatus(reachable = e !is ProveException.Unreachable && e !is ProveException.Timeout, failure = redactStatusFailure(e))
        } catch (e: IOException) {
            ServerStatus(reachable = false, failure = classifyIo(e, "the status check", timeouts.statusReadMs))
        }
    }

    /**
     * Status with retry + exponential backoff while the server is unreachable,
     * timing out, or answering /ready as busy. [onAttempt] reports progress.
     */
    suspend fun statusWithRetry(
        policy: RetryPolicy = RetryPolicy(),
        onAttempt: (attempt: Int, nextDelayMs: Long) -> Unit = { _, _ -> }
    ): ServerStatus {
        var last: ServerStatus? = null
        for (attempt in 1..policy.maxAttempts) {
            val wait = policy.delayBefore(attempt)
            onAttempt(attempt, wait)
            if (wait > 0) delay(wait)
            val s = status()
            last = s
            if (s.reachable && s.failure == null && s.readyStatus != "busy") return s
            if (s.failure is ProveException.Http || s.failure is ProveException.BadResponse) return s
        }
        return last!!
    }

    /**
     * Proves one serialized proving payload. Returns the raw proof bytes.
     * Throws a [ProveException] on failure, or CancellationException when the
     * calling coroutine is cancelled (the connection is dropped immediately).
     */
    suspend fun prove(payload: ByteArray, mainnetCandidate: Boolean = false): ByteArray = withContext(Dispatchers.IO) {
        if (mainnetCandidate) {
            ProofJobInput.mainnetBaseUrlError(baseUrl)?.let { throw ProveException.BadResponse(it) }
            if (payload.size > 2 * 1024 * 1024 || !PayloadInspector.inspect(payload).headerOk ||
                payload.size <= PayloadInspector.PROVE_HEADER.length) {
                throw ProveException.BadResponse("Expected a complete Midnight proving payload up to 2 MiB.")
            }
            val preflight = status()
            // Keep the distinct failure kinds distinct: an unreachable
            // server, a timeout, a 429/503 from the status sweep are the
            // same failures the testnet path reports, not a generic
            // bad response. Only a reachable server that fails the
            // mainnet gate itself (wrong version, not ready, no V3)
            // collapses to BadResponse below. Failures that carry a raw
            // server body (Http, Rejected) keep their kind but not the
            // body — the same hiding the /prove path below applies.
            preflight.failure?.let { throw hideServerBody(it) }
            if (preflight.queueFull) throw ProveException.QueueFull()
            val versions = preflight.proofVersions.orEmpty().trim()
            if (!preflight.versionMatches || !preflight.ready ||
                !versions.matches(Regex("""\[\s*"V[0-9]+"(?:\s*,\s*"V[0-9]+")*\s*]""")) ||
                !versions.removeSurrounding("[", "]").split(",").any { it.trim() == "\"V3\"" }) {
                throw ProveException.BadResponse("Expected a ready local proof server 9.0.2 with V3 support.")
            }
        }
        val conn = openConnection("/prove")
        proveConnection = conn
        try {
            runInterruptible(conn) {
                conn.requestMethod = "POST"
                conn.setRequestProperty("Content-Type", "application/octet-stream")
                conn.doOutput = true
                conn.setFixedLengthStreamingMode(payload.size)
                conn.connectTimeout = timeouts.connectMs
                conn.readTimeout = timeouts.proveReadMs
                conn.outputStream.use { it.write(payload) }
                val code = conn.responseCode
                if (code in 200..299) {
                    val bytes = conn.inputStream.use { it.readBytes() }
                    if (!ProofFormat.isProof(bytes)) {
                        throw ProveException.BadResponse(
                            "HTTP $code but the body (${bytes.size} bytes) isn't headed `${ProofFormat.PROOF_HEADER_TEXT}`."
                        )
                    }
                    bytes
                } else {
                    val body = if (mainnetCandidate) SERVER_DETAILS_HIDDEN else conn.errorStream?.bufferedReader()?.use { it.readText() }.orEmpty()
                    throw classifyHttp(code, body)
                }
            }
        } catch (e: IOException) {
            throw classifyIo(e, "the proof request", timeouts.proveReadMs)
        } finally {
            if (proveConnection === conn) proveConnection = null
            conn.disconnect()
        }
    }

    /**
     * Mainnet mode never surfaces a raw server error body (it can echo
     * private inputs). The failure KIND is preserved; only the body a
     * kind carries is replaced with the fixed hidden-details text.
     */
    private fun hideServerBody(e: ProveException): ProveException = when (e) {
        is ProveException.Http -> ProveException.Http(e.code, SERVER_DETAILS_HIDDEN)
        is ProveException.Rejected -> ProveException.Rejected(SERVER_DETAILS_HIDDEN)
        else -> e
    }

    /** Runs blocking I/O so coroutine cancellation disconnects the socket at once. */
    private suspend fun <T> runInterruptible(conn: HttpURLConnection, block: () -> T): T =
        suspendCancellableCoroutine { cont ->
            val worker = Thread({
                try {
                    val r = block()
                    if (cont.isActive) cont.resume(r)
                } catch (t: Throwable) {
                    if (cont.isActive) cont.resumeWithException(t)
                }
            }, "prove-io")
            cont.invokeOnCancellation { conn.disconnect(); worker.interrupt() }
            worker.start()
        }

    private fun openConnection(path: String): HttpURLConnection {
        val url = URL(baseUrl + path)
        val connection = if (ProofJobInput.isLocalhost(baseUrl)) url.openConnection(java.net.Proxy.NO_PROXY)
            else url.openConnection()
        return (connection as HttpURLConnection).apply { instanceFollowRedirects = false; useCaches = false }
    }

    private fun getRaw(path: String): Pair<Int, String> {
        val conn = openConnection(path)
        try {
            conn.requestMethod = "GET"
            conn.connectTimeout = timeouts.connectMs
            conn.readTimeout = timeouts.statusReadMs
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            return code to (stream?.bufferedReader()?.use { it.readText() } ?: "")
        } catch (e: IOException) {
            throw classifyIo(e, "GET $path", timeouts.statusReadMs)
        } finally {
            conn.disconnect()
        }
    }

    private fun getText(path: String): String {
        val (code, text) = getRaw(path)
        if (code !in 200..299) throw classifyHttp(code, text)
        return text
    }

    companion object {
        /** Fixed replacement for server error bodies in mainnet mode. */
        const val SERVER_DETAILS_HIDDEN = "Server details hidden for private inputs."

        /**
         * Status-path redaction (CLAUDE-AP-44): failures the server card can
         * render must not carry a server-supplied body. An [ProveException.Http]
         * keeps its code but drops the body (the message falls back to
         * "no message"); a [ProveException.Rejected] — a payload verdict, which
         * a status route never issued — becomes a plain Http with no body.
         * Fixed-text failures (queue full, busy, unreachable, timeout) pass
         * through unchanged. The prove path does NOT use this: its 400
         * rejection message is the server's own parser feedback to the user.
         */
        fun redactStatusFailure(e: ProveException): ProveException = when (e) {
            is ProveException.Http -> ProveException.Http(e.code, "")
            is ProveException.Rejected -> ProveException.Http(400, "")
            else -> e
        }

        /** Joe nit 4: drop non-printable bytes the server sometimes puts in 400 bodies. */
        fun sanitizeServerMessage(body: String): String =
            body.filter { it == '\t' || it == '\n' || it == '\r' || it.code in 32..126 }
                .trim()
                .take(400)

        fun classifyHttp(code: Int, body: String): ProveException = when (code) {
            400 -> ProveException.Rejected(sanitizeServerMessage(body))
            429 -> ProveException.QueueFull()
            503 -> ProveException.Busy()
            else -> ProveException.Http(code, body)
        }

        fun classifyIo(e: IOException, what: String, readTimeoutMs: Int): ProveException = when (e) {
            is SocketTimeoutException ->
                if (e.message?.contains("connect", ignoreCase = true) == true)
                    ProveException.Unreachable("Connection timed out — is the server running at this address?")
                else ProveException.Timeout(what, readTimeoutMs / 1000)
            is ConnectException -> ProveException.Unreachable("Connection refused — nothing is listening at this address. Start the proof server, then retry.")
            is UnknownHostException -> ProveException.Unreachable("Unknown host — check the address on the Server tab.")
            is java.net.UnknownServiceException -> ProveException.Unreachable(Copy.URL_OFF_PHONE_NEEDS_HTTPS)
            is InterruptedIOException -> ProveException.Unreachable("The request was interrupted.")
            else -> ProveException.Unreachable(e.message ?: e.javaClass.simpleName)
        }
    }
}
