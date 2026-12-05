package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-51: pin the failure card's display decisions, extracted
 * from the `FailureCard` composable as the pure [failureCardTone],
 * [failureCardTitle], [failureCardShowsRetry] and
 * [failureCardShowsServer]:
 *  - Tone: CANCELLED alone is NEUTRAL (the user chose to stop;
 *    the card's icon follows the tone, info glyph not warning),
 *    INTERRUPTED alone is WARN, and every other state that can
 *    reach the card is ERROR.
 *  - Title: CANCELLED / INTERRUPTED show their fixed titles
 *    whatever failure was recorded; otherwise an "Invalid"
 *    failure's own title stands alone, and any other failure is
 *    prefixed "Proof failed: " with its title's first letter
 *    lower-cased.
 *  - Retry is offered only with a surviving payload and never
 *    for "Invalid" — the same payload would fail identically.
 *  - The Server jump is offered only for the four server-side
 *    kinds (Unreachable / Busy / QueueFull / Timeout).
 * The tone table iterates every [JobState] entry, so a future
 * state added to the enum fails here until its tone is decided.
 */
class Ap51FailureCardTest {

    @Test fun toneIsNeutralOnlyForCancelledAndWarnOnlyForInterrupted() {
        for (state in JobState.entries) {
            val expected = when (state) {
                JobState.CANCELLED -> Tone.NEUTRAL
                JobState.INTERRUPTED -> Tone.WARN
                else -> Tone.ERROR
            }
            assertEquals("tone for $state", expected, failureCardTone(state))
        }
        assertEquals(Tone.NEUTRAL, failureCardTone(JobState.CANCELLED))
        assertEquals(Tone.WARN, failureCardTone(JobState.INTERRUPTED))
        assertEquals(Tone.ERROR, failureCardTone(JobState.FAILED))
    }

    @Test fun cancelledAndInterruptedTitlesIgnoreTheRecordedFailure() {
        val f = FailureInfo("Unreachable", "Can't reach the proof server", "detail")
        assertEquals("Proof cancelled", failureCardTitle(JobState.CANCELLED, f))
        assertEquals("Proof interrupted", failureCardTitle(JobState.INTERRUPTED, f))
        val invalid = FailureInfo("Invalid", "Payload is not valid hex", "detail")
        assertEquals("Proof cancelled", failureCardTitle(JobState.CANCELLED, invalid))
        assertEquals("Proof interrupted", failureCardTitle(JobState.INTERRUPTED, invalid))
    }

    @Test fun invalidFailureTitleStandsAlone() {
        val f = FailureInfo("Invalid", "Payload is not valid hex", "detail")
        assertEquals("Payload is not valid hex", failureCardTitle(JobState.FAILED, f))
    }

    @Test fun otherFailureTitlesArePrefixedAndLowerCased() {
        val f = FailureInfo("Unreachable", "Can't reach the proof server", "detail")
        assertEquals(
            "Proof failed: can't reach the proof server",
            failureCardTitle(JobState.FAILED, f)
        )
        // The fallback failure FailureCard substitutes when a session
        // carries none: kind "Unexpected", title = ERR_CARD_TITLE.
        val fallback = FailureInfo("Unexpected", Copy.ERR_CARD_TITLE, "")
        assertEquals(
            "Proof failed: proof failed",
            failureCardTitle(JobState.FAILED, fallback)
        )
        // A title already lower-case passes through unchanged.
        val lower = FailureInfo("Timeout", "timed out", "detail")
        assertEquals("Proof failed: timed out", failureCardTitle(JobState.FAILED, lower))
    }

    @Test fun retryNeedsAPayloadAndANonInvalidFailure() {
        assertTrue(failureCardShowsRetry("abcd", "Unreachable"))
        assertTrue(failureCardShowsRetry("abcd", "Unexpected"))
        assertFalse(failureCardShowsRetry("", "Unreachable"))
        assertFalse(failureCardShowsRetry("abcd", "Invalid"))
        assertFalse(failureCardShowsRetry("", "Invalid"))
    }

    @Test fun serverJumpOnlyForTheFourServerSideKinds() {
        for (kind in listOf("Unreachable", "Busy", "QueueFull", "Timeout")) {
            assertTrue("server jump for $kind", failureCardShowsServer(kind))
        }
        for (kind in listOf("Invalid", "Rejected", "BadResponse", "Http", "Unexpected", "Interrupted")) {
            assertFalse("no server jump for $kind", failureCardShowsServer(kind))
        }
    }
}
