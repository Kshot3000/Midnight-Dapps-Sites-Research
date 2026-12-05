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
            StatusOrb(color = color, pulsing = h.kind == HealthKind.ONLINE || h.kind == HealthKind.CHECKING)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    if (h.kind == HealthKind.CHECKING && h.attempt <= 1) Copy.STATUS_CHECKING else h.headline,
                    style = MaterialTheme.typography.titleMedium, color = MidnightPalette.Starlight
                )
                Text(healthDetail(h, state.settings.baseUrl), style = MaterialTheme.typography.bodySmall, color = MidnightPalette.Moonlight)
            }
        }
        val s = h.status
        if (s != null && s.reachable && s.failure == null) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                MidnightChip("v${s.version ?: "?"}", if (s.versionMatches) MidnightPalette.ProofGlow else MidnightPalette.WarningAmber)
                MidnightChip(Copy.chipProofs(Copy.formatProofVersions(s.proofVersions)), MidnightPalette.VioletText)
                s.jobCapacity?.let { MidnightChip(Copy.chipJobs(it), MidnightPalette.Moonlight) }
                MidnightChip("Queue ${s.jobsProcessing + s.jobsPending}", if (s.queueFull) MidnightPalette.WarningAmber else MidnightPalette.Moonlight)
                s.latencyMs?.let { MidnightChip("$it ms", MidnightPalette.Moonlight) }
                if (state.offPhone) MidnightChip("REMOTE", MidnightPalette.WarningAmber)
            }
        }
        GhostButton(
            text = if (h.kind == HealthKind.UNKNOWN) "Check server" else "Check again",
            onClick = onCheck,
            enabled = h.kind != HealthKind.CHECKING,
            icon = Icons.Filled.Refresh,
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).testTag("check-server")
        )
    }
}
