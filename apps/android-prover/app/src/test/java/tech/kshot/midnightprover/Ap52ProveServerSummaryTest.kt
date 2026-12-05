package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-52: pin the compact Prove-screen server summary's
 * display decisions, extracted from the `ProveServerSummary`
 * composable as the pure [proveServerSummaryLabel] and
 * [proveServerCheckEnabled]:
 *  - Label: an opted-in off-phone server is named "Off-phone
 *    server"; the default on-phone server is "On-phone server".
 *    The wording is the privacy-relevant distinction the summary
 *    exists to surface, so it is pinned verbatim.
 *  - Check button: disabled while a check is already in flight
 *    (CHECKING) and disabled while a proof is running, for every
 *    health kind; enabled in every other combination. The kind
 *    table iterates every [HealthKind] entry, so a future kind
 *    added to the enum fails here until its behaviour is decided.
 */
class Ap52ProveServerSummaryTest {

    @Test fun labelNamesOffPhoneOnlyWhenOptedIn() {
        assertEquals("Off-phone server", proveServerSummaryLabel(true))
        assertEquals("On-phone server", proveServerSummaryLabel(false))
    }

    @Test fun checkDisabledWhileCheckingWhateverTheProofState() {
        assertFalse(proveServerCheckEnabled(HealthKind.CHECKING, isRunning = false))
        assertFalse(proveServerCheckEnabled(HealthKind.CHECKING, isRunning = true))
    }

    @Test fun checkDisabledWhileProvingForEveryKind() {
        for (kind in HealthKind.entries) {
            assertFalse("check while proving for $kind", proveServerCheckEnabled(kind, isRunning = true))
        }
    }

    @Test fun checkEnabledWhenIdleForEveryKindExceptChecking() {
        for (kind in HealthKind.entries) {
            val expected = kind != HealthKind.CHECKING
            assertEquals("check while idle for $kind", expected, proveServerCheckEnabled(kind, isRunning = false))
        }
        assertTrue(proveServerCheckEnabled(HealthKind.ONLINE, isRunning = false))
        assertTrue(proveServerCheckEnabled(HealthKind.OFFLINE, isRunning = false))
    }
}
