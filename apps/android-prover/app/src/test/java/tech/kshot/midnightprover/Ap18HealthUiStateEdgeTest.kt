package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-18: pin the previously untested precedence chain in
 * [ServerHealth.from], the full canProve / headline matrices, and the
 * derived values on [ProverUiState] (draftError / draftInfo / urlError /
 * offPhone / urlDirty). Grok17LogicTest's ServerHealthTest covers the
 * one-kind-at-a-time mapping only; these tests pin what wins when several
 * conditions hold at once, which is exactly the state a real failing
 * server presents.
 */
class Ap18ServerHealthPrecedenceTest {
    private fun ok(
        version: String? = "9.0.2",
        ready: Boolean = true,
        readyStatus: String = "ok",
        failure: ProveException? = null,
        reachable: Boolean = true
    ) = ServerStatus(
        reachable = reachable, version = version, ready = ready,
        readyStatus = readyStatus, failure = failure
    )

    @Test fun timeoutBeatsBusyWrongVersionAndOffline() {
        val s = ok(
            version = "9.0.0", ready = false, readyStatus = "busy",
            failure = ProveException.Timeout("the status check", 8), reachable = false
        )
        assertEquals(HealthKind.TIMEOUT, ServerHealth.from(s, "http://192.168.1.20:6300").kind)
    }

    @Test fun unreachableBeatsAnyNonTimeoutFailure() {
        // !reachable is checked before the generic failure branch, so even an
        // Http failure on an unreachable status reads OFFLINE, never ERROR.
        val s = ok(failure = ProveException.Http(500, "boom"), reachable = false)
        assertEquals(HealthKind.OFFLINE, ServerHealth.from(s).kind)
    }

    @Test fun failureBeatsBusyNotReadyAndWrongVersion() {
        val s = ok(version = "9.0.0", ready = false, readyStatus = "busy", failure = ProveException.Http(500, "boom"))
        assertEquals(HealthKind.ERROR, ServerHealth.from(s).kind)
    }

    @Test fun busyBeatsNotReadyAndWrongVersion() {
        val s = ok(version = "9.0.0", ready = false, readyStatus = "busy")
        assertEquals(HealthKind.BUSY, ServerHealth.from(s).kind)
    }

    @Test fun notReadyBeatsWrongVersion() {
        val s = ok(version = "9.0.0", ready = false, readyStatus = "loading")
        assertEquals(HealthKind.NOT_READY, ServerHealth.from(s).kind)
    }

    @Test fun wrongVersionBeatsUnencrypted() {
        val s = ok(version = "9.0.0")
        assertEquals(HealthKind.WRONG_VERSION, ServerHealth.from(s, "http://192.168.1.20:6300").kind)
    }

    @Test fun unencryptedOnlyForOffPhonePlainHttp() {
        // Off-phone https is fine.
        assertEquals(HealthKind.ONLINE, ServerHealth.from(ok(), "https://192.168.1.20:6300").kind)
        // No base URL supplied: the encryption check is skipped entirely.
        assertEquals(HealthKind.ONLINE, ServerHealth.from(ok()).kind)
        assertEquals(HealthKind.ONLINE, ServerHealth.from(ok(), "").kind)
        // On-phone http is the Route 3 norm, not UNENCRYPTED.
        assertEquals(HealthKind.ONLINE, ServerHealth.from(ok(), "http://127.0.0.1:6300").kind)
        assertEquals(HealthKind.ONLINE, ServerHealth.from(ok(), "http://localhost:6300").kind)
        // And the positive case still fires.
        assertEquals(HealthKind.UNENCRYPTED, ServerHealth.from(ok(), "http://192.168.1.20:6300").kind)
    }
}

class Ap18CanProveHeadlineTest {
    @Test fun canProveMatrix() {
        val provable = setOf(HealthKind.ONLINE, HealthKind.WRONG_VERSION, HealthKind.NOT_READY, HealthKind.BUSY)
        for (kind in HealthKind.values()) {
            assertEquals("canProve for $kind", kind in provable, ServerHealth(kind = kind).canProve)
        }
    }

    @Test fun headlineForEveryKind() {
        assertEquals("Not checked yet", ServerHealth(HealthKind.UNKNOWN).headline)
        assertEquals("Checking proof server…", ServerHealth(HealthKind.CHECKING, attempt = 1, maxAttempts = 4).headline)
        assertEquals("Checking proof server…", ServerHealth(HealthKind.CHECKING, attempt = 0, maxAttempts = 4).headline)
        assertEquals("Retrying (3 of 4)…", ServerHealth(HealthKind.CHECKING, attempt = 3, maxAttempts = 4).headline)
        assertEquals("Proof server online", ServerHealth(HealthKind.ONLINE).headline)
        assertEquals("Proof server busy", ServerHealth(HealthKind.BUSY).headline)
        assertEquals("Server not ready", ServerHealth(HealthKind.NOT_READY).headline)
        assertEquals("Unexpected server version", ServerHealth(HealthKind.WRONG_VERSION).headline)
        assertEquals("The proof server timed out", ServerHealth(HealthKind.TIMEOUT).headline)
        assertEquals("Server is not using https", ServerHealth(HealthKind.UNENCRYPTED).headline)
        assertEquals("Proof server offline", ServerHealth(HealthKind.OFFLINE).headline)
    }

    @Test fun errorHeadlineUsesFailureTitleOrFallback() {
        val withFailure = ServerHealth.from(
            ServerStatus(reachable = true, failure = ProveException.Http(500, "boom"))
        )
        assertEquals(HealthKind.ERROR, withFailure.kind)
        assertEquals("Server error (HTTP 500)", withFailure.headline)
        // No status at all: the generic fallback, never a crash or a blank.
        assertEquals("Server error", ServerHealth(HealthKind.ERROR, status = null).headline)
    }
}

class Ap18ProverUiStateDerivedTest {
    private val loopbackSettings = ProverSettings(baseUrl = "http://127.0.0.1:6300")

    @Test fun draftErrorIsNullForBlankAndValidDrafts() {
        assertNull(ProverUiState(settings = loopbackSettings, draft = "").draftError)
        assertNull(ProverUiState(settings = loopbackSettings, draft = "   ").draftError)
        assertNull(ProverUiState(settings = loopbackSettings, draft = "00ff").draftError)
        assertEquals(Copy.INPUT_NOT_HEX, ProverUiState(settings = loopbackSettings, draft = "zz").draftError)
        assertEquals(Copy.INPUT_ODD, ProverUiState(settings = loopbackSettings, draft = "0").draftError)
    }

    @Test fun draftInfoIsNullForBlankOrInvalidAndPresentForValidHex() {
        assertNull(ProverUiState(settings = loopbackSettings, draft = "").draftInfo)
        assertNull(ProverUiState(settings = loopbackSettings, draft = "zz").draftInfo)
        val info = ProverUiState(settings = loopbackSettings, draft = "00ff").draftInfo
        assertNotNull(info)
        assertEquals(2, info!!.sizeBytes)
        assertFalse(info.headerOk)
    }

    @Test fun urlErrorFollowsTheBuildPolicy() {
        if (BuildConfig.MAINNET_CANDIDATE) {
            val settings = loopbackSettings.copy(allowOffPhone = true)
            assertNotNull(ProverUiState(settings = settings, urlDraft = "https://192.168.1.20:6300").urlError)
            assertNotNull(ProverUiState(settings = settings, urlDraft = "http://localhost:6300").urlError)
            assertNull(ProverUiState(settings = settings, urlDraft = "http://127.0.0.1:6300").urlError)
            assertNull(ProverUiState(settings = settings, urlDraft = "http://[::1]:6300").urlError)
            return
        }
        val offPhoneDraft = "http://192.168.1.20:6300"
        assertEquals(
            Copy.URL_OFF_PHONE_DISABLED,
            ProverUiState(settings = loopbackSettings, urlDraft = offPhoneDraft).urlError
        )
        assertEquals(
            Copy.URL_OFF_PHONE_NEEDS_HTTPS,
            ProverUiState(
                settings = loopbackSettings.copy(allowOffPhone = true), urlDraft = offPhoneDraft
            ).urlError
        )
        assertNull(
            ProverUiState(
                settings = loopbackSettings.copy(allowOffPhone = true), urlDraft = "https://192.168.1.20:6300"
            ).urlError
        )
        assertNull(ProverUiState(settings = loopbackSettings, urlDraft = "http://127.0.0.1:6300").urlError)
    }

    @Test fun offPhoneReflectsTheCommittedUrlNotTheDraft() {
        assertFalse(ProverUiState(settings = loopbackSettings, urlDraft = "https://192.168.1.20:6300").offPhone)
        assertTrue(
            ProverUiState(settings = ProverSettings(baseUrl = "https://192.168.1.20:6300")).offPhone
        )
    }

    @Test fun urlDirtyComparesTheNormalisedDraft() {
        assertFalse(ProverUiState(settings = loopbackSettings, urlDraft = "http://127.0.0.1:6300").urlDirty)
        // Trailing slash and a missing scheme normalise away: not dirty.
        assertFalse(ProverUiState(settings = loopbackSettings, urlDraft = "http://127.0.0.1:6300/").urlDirty)
        assertFalse(ProverUiState(settings = loopbackSettings, urlDraft = "127.0.0.1:6300").urlDirty)
        // A different port or host is a real change.
        assertTrue(ProverUiState(settings = loopbackSettings, urlDraft = "http://127.0.0.1:6301").urlDirty)
        assertTrue(ProverUiState(settings = loopbackSettings, urlDraft = "http://localhost:6300").urlDirty)
    }
}
