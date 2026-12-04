package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * CLAUDE-AP-37: pin the chronometer-base decision that used to live
 * inline in ProveService.ongoing — a session with a recorded start
 * counts from that start, and a session with no recorded start
 * (zero or negative) counts from the supplied "now" instead of the
 * epoch. These tests keep the extraction behaviour-identical.
 */
class Ap37OngoingNotificationWhenTest {

    @Test fun aRecordedStartIsUsedVerbatim() {
        assertEquals(1_700_000_000_000L, ongoingNotificationWhen(1_700_000_000_000L, 1_700_000_005_000L))
    }

    @Test fun aStartOfOneMillisecondCountsAsRecorded() {
        // The guard is strictly positive, so 1 ms is a real start.
        assertEquals(1L, ongoingNotificationWhen(1L, 999L))
    }

    @Test fun zeroStartFallsBackToNow() {
        assertEquals(999L, ongoingNotificationWhen(0L, 999L))
    }

    @Test fun negativeStartFallsBackToNow() {
        assertEquals(999L, ongoingNotificationWhen(-1L, 999L))
        assertEquals(999L, ongoingNotificationWhen(Long.MIN_VALUE, 999L))
    }

    @Test fun nowIsPassedThroughVerbatim() {
        assertEquals(0L, ongoingNotificationWhen(0L, 0L))
        assertEquals(Long.MAX_VALUE, ongoingNotificationWhen(0L, Long.MAX_VALUE))
    }
}
