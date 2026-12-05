package tech.kshot.midnightprover

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

/**
 * The colour the server card's orb and border carry for a health
 * state. The groups are the meaning: only ONLINE gets the proof
 * glow, only CHECKING violet, the degraded-but-reachable states
 * (BUSY / NOT_READY / WRONG_VERSION / UNENCRYPTED / TIMEOUT) share
 * the warning amber, OFFLINE and ERROR share the error rose, and
 * UNKNOWN — not checked yet — is the dim neutral. The colour is
 * never the only signal (headline and detail text accompany it),
 * but a state in the wrong group would contradict that text at a
 * glance. Pure so the JVM tests can pin it (CLAUDE-AP-46).
 */
fun healthColor(kind: HealthKind): Color = when (kind) {
    HealthKind.ONLINE -> MidnightPalette.ProofGlow
    HealthKind.CHECKING -> MidnightPalette.VioletText
    HealthKind.BUSY, HealthKind.NOT_READY, HealthKind.WRONG_VERSION, HealthKind.UNENCRYPTED, HealthKind.TIMEOUT -> MidnightPalette.WarningAmber
    HealthKind.OFFLINE, HealthKind.ERROR -> MidnightPalette.ErrorRose
    HealthKind.UNKNOWN -> MidnightPalette.DimStar
}

/**
 * One-line explanation under the headline for each health state;
 * also half of the card's accessibility content description, so it
 * is what a screen reader announces. CHECKING shows the URL on the
 * first attempt and switches to the backoff wording only on
 * retries; WRONG_VERSION names the reported version ("?" when no
 * status was captured); ERROR surfaces the failure's own message
 * and is an empty line when there is no status (the headline still
 * carries the title). Pure so the JVM tests can pin it
 * (CLAUDE-AP-47).
 */
fun healthDetail(h: ServerHealth, url: String): String = when (h.kind) {
    HealthKind.UNKNOWN -> Copy.STATUS_NOT_CHECKED
    HealthKind.CHECKING -> if (h.attempt <= 1) url else "No answer yet — retrying with backoff."
    HealthKind.ONLINE -> url
    HealthKind.BUSY -> Copy.STATUS_BUSY
    HealthKind.NOT_READY -> Copy.STATUS_NOT_READY
    HealthKind.WRONG_VERSION -> Copy.statusVersionMismatch(h.status?.version ?: "?")
    HealthKind.TIMEOUT -> Copy.STATUS_TIMEOUT
    HealthKind.UNENCRYPTED -> Copy.STATUS_UNENCRYPTED
    HealthKind.OFFLINE -> Copy.statusUnreachable(url)
    HealthKind.ERROR -> h.status?.failure?.message ?: ""
}

/**
 * The chip row under the server card's headline: (text, colour)
 * pairs in display order. Shown only for a status that actually
 * answered — reachable with no failure; a missing, unreachable or
 * failed status yields no chips at all, so the card never decorates
 * a server it could not read. Inside the row: the version chip is
 * the proof glow only when the version matches 9.0.2 (amber
 * otherwise, "?" when none was reported), the proofs chip is always
 * violet, the capacity and latency chips appear only when the
 * server reported those values, the queue chip totals processing +
 * pending and turns amber only when the queue is full, and the
 * REMOTE chip (amber) appears only for an off-phone server — the
 * warning that private inputs leave this phone. Pure so the JVM
 * tests can pin it (CLAUDE-AP-48).
 */
fun serverChips(s: ServerStatus?, offPhone: Boolean): List<Pair<String, Color>> {
    if (s == null || !s.reachable || s.failure != null) return emptyList()
    return buildList {
        add("v${s.version ?: "?"}" to if (s.versionMatches) MidnightPalette.ProofGlow else MidnightPalette.WarningAmber)
        add(Copy.chipProofs(Copy.formatProofVersions(s.proofVersions)) to MidnightPalette.VioletText)
        s.jobCapacity?.let { add(Copy.chipJobs(it) to MidnightPalette.Moonlight) }
        add("Queue ${s.jobsProcessing + s.jobsPending}" to if (s.queueFull) MidnightPalette.WarningAmber else MidnightPalette.Moonlight)
        s.latencyMs?.let { add("$it ms" to MidnightPalette.Moonlight) }
        if (offPhone) add("REMOTE" to MidnightPalette.WarningAmber)
    }
}

/**
 * The headline text the server card actually displays. It differs
 * from [ServerHealth.headline] in exactly one place: on the first
 * CHECKING attempt the card shows the generic [Copy.STATUS_CHECKING]
 * ("Checking the server…") instead of the headline's "Checking
 * proof server…". Retries (attempt > 1) and every other state show
 * the headline itself — including ERROR, which surfaces the
 * failure's own title. The card's accessibility description keeps
 * using [ServerHealth.headline] directly; this function is only the
 * visible text. Pure so the JVM tests can pin it (CLAUDE-AP-49).
 */
fun serverCardHeadline(h: ServerHealth): String =
    if (h.kind == HealthKind.CHECKING && h.attempt <= 1) Copy.STATUS_CHECKING else h.headline

/**
 * The server card's check button: (label, enabled). Before the
 * first check the button invites one ("Check server"); once any
 * result exists it offers a re-check ("Check again") — including
 * while CHECKING, where the label already reads "Check again" but
 * the button is disabled, so a check already in flight cannot be
 * stacked. Every other state is enabled. Pure so the JVM tests
 * can pin it (CLAUDE-AP-50).
 */
fun serverCheckButton(kind: HealthKind): Pair<String, Boolean> =
    (if (kind == HealthKind.UNKNOWN) "Check server" else "Check again") to (kind != HealthKind.CHECKING)

/**
 * Whether the server card's status orb pulses. Only the two live
 * states pulse: ONLINE (the server is there and answering) and
 * CHECKING (a check is in flight). Every settled or not-yet-run
 * state is still — including the warning and error states, whose
 * colour and text already carry the signal. Pure so the JVM
 * tests can pin it (CLAUDE-AP-50).
 */
fun serverOrbPulsing(kind: HealthKind): Boolean =
    kind == HealthKind.ONLINE || kind == HealthKind.CHECKING

/** Server status hero. [compact] = the summary pill used on the Prove tab. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ServerStatusCard(state: ProverUiState, onCheck: () -> Unit, modifier: Modifier = Modifier, onOpen: (() -> Unit)? = null) {
    val h = state.health
    val color = healthColor(h.kind)
    MidnightCard(
        modifier = modifier
            .testTag("server-card")
            .then(if (onOpen != null) Modifier.clickable(onClickLabel = "Open server details", onClick = onOpen) else Modifier),
        borderColor = color.copy(alpha = 0.45f)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
            modifier = Modifier.semantics(mergeDescendants = true) {
                contentDescription = "Server status: ${h.headline}. ${healthDetail(h, state.settings.baseUrl)}"
                liveRegion = LiveRegionMode.Polite
            }
        ) {
            StatusOrb(color = color, pulsing = serverOrbPulsing(h.kind))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    serverCardHeadline(h),
                    style = MaterialTheme.typography.titleMedium, color = MidnightPalette.Starlight
                )
                Text(healthDetail(h, state.settings.baseUrl), style = MaterialTheme.typography.bodySmall, color = MidnightPalette.Moonlight)
            }
        }
        val chips = serverChips(h.status, state.offPhone)
        if (chips.isNotEmpty()) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                chips.forEach { (text, chipColor) -> MidnightChip(text, chipColor) }
            }
        }
        val (checkLabel, checkEnabled) = serverCheckButton(h.kind)
        GhostButton(
            text = checkLabel,
            onClick = onCheck,
            enabled = checkEnabled,
            icon = Icons.Filled.Refresh,
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).testTag("check-server")
        )
    }
}
