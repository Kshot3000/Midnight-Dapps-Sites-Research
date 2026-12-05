package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-46: pin [healthColor], the mapping from server-health
 * state to the colour the server card's orb and border carry. The
 * colour is never the only signal — the card also shows the headline
 * and detail text — but it is the at-a-glance signal, and the groups
 * are the meaning: only ONLINE is the proof glow, only CHECKING is
 * violet, the five degraded-but-reachable or retryable states share
 * the warning amber, OFFLINE and ERROR share the error rose, and
 * UNKNOWN (not checked yet) is the dim neutral. A state drifting
 * into the wrong group would tell the user the opposite of what the
 * text says — e.g. an offline server glowing as if it were online.
 */
class Ap46HealthColorTest {

    @Test fun onlineIsTheProofGlow() {
        assertEquals(MidnightPalette.ProofGlow, healthColor(HealthKind.ONLINE))
    }

    @Test fun checkingIsViolet() {
        assertEquals(MidnightPalette.VioletText, healthColor(HealthKind.CHECKING))
    }

    @Test fun degradedStatesShareTheWarningAmber() {
        for (kind in listOf(
            HealthKind.BUSY,
            HealthKind.NOT_READY,
            HealthKind.WRONG_VERSION,
            HealthKind.UNENCRYPTED,
            HealthKind.TIMEOUT
        )) {
            assertEquals("$kind", MidnightPalette.WarningAmber, healthColor(kind))
        }
    }

    @Test fun offlineAndErrorShareTheErrorRose() {
        assertEquals(MidnightPalette.ErrorRose, healthColor(HealthKind.OFFLINE))
        assertEquals(MidnightPalette.ErrorRose, healthColor(HealthKind.ERROR))
    }

    @Test fun unknownIsTheDimNeutral() {
        assertEquals(MidnightPalette.DimStar, healthColor(HealthKind.UNKNOWN))
    }

    @Test fun everyKindMapsAndTheFiveGroupsStayDistinct() {
        // healthColor is a `when` over every kind, so a new kind
        // cannot compile unmapped; this pins that the five meaning
        // groups also stay five distinct colours — collapsing two
        // groups into one colour would merge their meanings.
        val colours = HealthKind.entries.map { healthColor(it) }
        assertEquals(HealthKind.entries.size, colours.size)
        assertEquals(5, colours.toSet().size)
        assertTrue(colours.none { it == MidnightPalette.Starlight })
    }
}
