package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-50: pin the server card's two remaining inline display
 * decisions, extracted as the pure [serverCheckButton] and
 * [serverOrbPulsing]:
 *  - The check button says "Check server" only before the first
 *    check (UNKNOWN); every other state — including CHECKING —
 *    says "Check again".
 *  - The button is disabled only while CHECKING, so an in-flight
 *    check cannot be stacked; every settled state can re-check.
 *  - The orb pulses only for the two live states, ONLINE and
 *    CHECKING; warning, error and not-yet-run states are still.
 * The tables iterate every [HealthKind] entry, so a future state
 * added to the enum fails here until its behaviour is decided.
 */
class Ap50ServerCardActionsTest {

    @Test fun checkButtonLabelIsCheckServerOnlyBeforeTheFirstCheck() {
        for (kind in HealthKind.entries) {
            val expected = if (kind == HealthKind.UNKNOWN) "Check server" else "Check again"
            assertEquals("label for $kind", expected, serverCheckButton(kind).first)
        }
    }

    @Test fun checkButtonIsDisabledOnlyWhileChecking() {
        for (kind in HealthKind.entries) {
            assertEquals("enabled for $kind", kind != HealthKind.CHECKING, serverCheckButton(kind).second)
        }
        // The CHECKING pair as a whole: re-check wording, but inert.
        assertEquals("Check again" to false, serverCheckButton(HealthKind.CHECKING))
        assertEquals("Check server" to true, serverCheckButton(HealthKind.UNKNOWN))
    }

    @Test fun orbPulsesOnlyForOnlineAndChecking() {
        for (kind in HealthKind.entries) {
            val expected = kind == HealthKind.ONLINE || kind == HealthKind.CHECKING
            assertEquals("pulsing for $kind", expected, serverOrbPulsing(kind))
        }
        assertTrue(serverOrbPulsing(HealthKind.ONLINE))
        assertTrue(serverOrbPulsing(HealthKind.CHECKING))
        assertFalse(serverOrbPulsing(HealthKind.OFFLINE))
        assertFalse(serverOrbPulsing(HealthKind.UNKNOWN))
    }
}
