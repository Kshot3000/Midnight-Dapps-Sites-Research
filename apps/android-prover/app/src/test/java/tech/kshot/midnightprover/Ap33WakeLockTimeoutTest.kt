package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * CLAUDE-AP-33: pin the wake-lock timeout conversion that used to live
 * inline in ProveService.acquireWakeLock — the stored prove-timeout
 * minutes become milliseconds, plus a fixed 30-second grace so the
 * lock outlives the HTTP wait it protects. The conversion does not
 * clamp (that is setProveTimeout's job, CLAUDE-AP-30); these tests
 * keep the extraction behaviour-identical.
 */
class Ap33WakeLockTimeoutTest {

    @Test fun theDefaultConvertsToElevenMinutesPlusGrace() {
        assertEquals(690_000L, wakeLockTimeoutMs(ProverSettings.DEFAULT_TIMEOUT_MINUTES))
    }

    @Test fun settingsChoicesConvertExactly() {
        // The four radio choices the Settings screen offers.
        assertEquals(330_000L, wakeLockTimeoutMs(5))
        assertEquals(660_000L + 30_000L, wakeLockTimeoutMs(11))
        assertEquals(1_830_000L, wakeLockTimeoutMs(30))
        assertEquals(3_630_000L, wakeLockTimeoutMs(60))
    }

    @Test fun rangeBoundsConvertExactly() {
        assertEquals(90_000L, wakeLockTimeoutMs(1))
        assertEquals(7_230_000L, wakeLockTimeoutMs(120))
    }

    @Test fun conversionDoesNotClamp() {
        // Clamping lives in clampedProveTimeoutMinutes (CLAUDE-AP-30);
        // a value already stored converts exactly as given, and even a
        // zero timeout still carries the grace.
        assertEquals(30_000L, wakeLockTimeoutMs(0))
        assertEquals(7_290_000L, wakeLockTimeoutMs(121))
    }

    @Test fun graceIsAlwaysThirtySeconds() {
        for (minutes in listOf(0, 1, 5, 11, 30, 60, 120)) {
            assertEquals(30_000L, wakeLockTimeoutMs(minutes) - minutes * 60_000L)
        }
    }
}
