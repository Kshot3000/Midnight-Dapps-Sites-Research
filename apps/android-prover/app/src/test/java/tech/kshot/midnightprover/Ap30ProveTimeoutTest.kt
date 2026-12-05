package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * CLAUDE-AP-30: pin the prove-timeout clamp that used to live inline
 * in ProverViewModel.setProveTimeout — a chosen wait is stored as-is
 * inside 1..120 minutes and clamped to the nearest bound outside it,
 * so a proof is never abandoned instantly by a zero/negative wait and
 * never waits unboundedly. The extraction is behaviour-identical;
 * these tests keep it that way.
 */
class Ap30ProveTimeoutTest {

    @Test fun zeroMinutesClampsUpToOne() {
        assertEquals(1, clampedProveTimeoutMinutes(0))
    }

    @Test fun negativeMinutesClampUpToOne() {
        assertEquals(1, clampedProveTimeoutMinutes(-5))
        assertEquals(1, clampedProveTimeoutMinutes(Int.MIN_VALUE))
    }

    @Test fun oneMinutePassesThrough() {
        assertEquals(1, clampedProveTimeoutMinutes(1))
    }

    @Test fun settingsChoicesPassThroughVerbatim() {
        // The four radio choices the Settings screen offers.
        assertEquals(5, clampedProveTimeoutMinutes(5))
        assertEquals(11, clampedProveTimeoutMinutes(11))
        assertEquals(30, clampedProveTimeoutMinutes(30))
        assertEquals(60, clampedProveTimeoutMinutes(60))
    }

    @Test fun theDefaultPassesThrough() {
        // 11 minutes: just above proof server 9.0.2's 600 s job timeout.
        assertEquals(
            ProverSettings.DEFAULT_TIMEOUT_MINUTES,
            clampedProveTimeoutMinutes(ProverSettings.DEFAULT_TIMEOUT_MINUTES)
        )
    }

    @Test fun twoHoursPassesThrough() {
        assertEquals(120, clampedProveTimeoutMinutes(120))
    }

    @Test fun aboveTwoHoursClampsDown() {
        assertEquals(120, clampedProveTimeoutMinutes(121))
        assertEquals(120, clampedProveTimeoutMinutes(Int.MAX_VALUE))
    }
}
