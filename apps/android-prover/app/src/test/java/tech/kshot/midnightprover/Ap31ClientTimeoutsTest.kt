package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * CLAUDE-AP-31: pin the timeouts conversion that used to live inline
 * in ProverViewModel.timeouts() — the stored prove-timeout minutes
 * become the client's prove read timeout in milliseconds, and the
 * connect / status-read timeouts stay at the ClientTimeouts defaults
 * so a long proof wait never slows the health check. The conversion
 * does not clamp (that is setProveTimeout's job, CLAUDE-AP-30); these
 * tests keep the extraction behaviour-identical.
 */
class Ap31ClientTimeoutsTest {

    @Test fun theDefaultConvertsToElevenMinutesInMillis() {
        // 11 minutes: just above proof server 9.0.2's 600 s job timeout.
        assertEquals(660_000, clientTimeoutsFor(ProverSettings.DEFAULT_TIMEOUT_MINUTES).proveReadMs)
    }

    @Test fun settingsChoicesConvertExactly() {
        // The four radio choices the Settings screen offers.
        assertEquals(300_000, clientTimeoutsFor(5).proveReadMs)
        assertEquals(660_000, clientTimeoutsFor(11).proveReadMs)
        assertEquals(1_800_000, clientTimeoutsFor(30).proveReadMs)
        assertEquals(3_600_000, clientTimeoutsFor(60).proveReadMs)
    }

    @Test fun rangeBoundsConvertExactly() {
        assertEquals(60_000, clientTimeoutsFor(1).proveReadMs)
        assertEquals(7_200_000, clientTimeoutsFor(120).proveReadMs)
    }

    @Test fun conversionDoesNotClamp() {
        // Clamping lives in clampedProveTimeoutMinutes (CLAUDE-AP-30);
        // a value already stored converts exactly as given.
        assertEquals(0, clientTimeoutsFor(0).proveReadMs)
        assertEquals(7_260_000, clientTimeoutsFor(121).proveReadMs)
    }

    @Test fun connectAndStatusTimeoutsStayAtDefaults() {
        val defaults = ClientTimeouts()
        for (minutes in listOf(1, 11, 60, 120)) {
            val converted = clientTimeoutsFor(minutes)
            assertEquals(defaults.connectMs, converted.connectMs)
            assertEquals(defaults.statusReadMs, converted.statusReadMs)
        }
        assertEquals(5_000, defaults.connectMs)
        assertEquals(8_000, defaults.statusReadMs)
    }
}
