package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * CLAUDE-AP-22: pin the completion-notification decision that used to live
 * inline in ProveService.notifyFinished — DONE wording (duration + proof
 * size), the deliberate silence for a user-cancelled job, and the failure
 * fallbacks for every other terminal state. The extraction is
 * behaviour-identical; these tests keep it that way.
 */
class Ap22FinishedNotificationTest {

    @Test fun doneSessionAnnouncesDurationAndProofSize() {
        // 2.5 s elapsed (1_000 -> 3_500 ms), 4 proof bytes ("aabbccdd").
        val s = ProveSession(
            state = JobState.DONE,
            startedAtMillis = 1_000,
            finishedAtMillis = 3_500,
            proofHex = "aabbccdd"
        )
        assertEquals(
            "Proof returned in 2.5 s" to "4 bytes proof. Tap to copy or share it.",
            finishedNotificationText(s)
        )
    }

    @Test fun doneSessionWithNoTimestampsReadsZeroSeconds() {
        val s = ProveSession(state = JobState.DONE, proofHex = "aa")
        assertEquals(
            "Proof returned in 0.0 s" to "1 bytes proof. Tap to copy or share it.",
            finishedNotificationText(s)
        )
    }

    @Test fun doneSessionFormatsKilobyteProofs() {
        // 2,940 bytes is the real DUST-spend proof size (CLAUDE-AP-4).
        val s = ProveSession(
            state = JobState.DONE,
            startedAtMillis = 1_000,
            finishedAtMillis = 62_000,
            proofHex = "ab".repeat(2_940)
        )
        assertEquals(
            "Proof returned in 1 min 01 s" to "2.9 KB proof. Tap to copy or share it.",
            finishedNotificationText(s)
        )
    }

    @Test fun cancelledSessionStaysSilent() {
        // Even with a failure recorded, a user cancel posts nothing.
        val s = ProveSession(
            state = JobState.CANCELLED,
            failure = FailureInfo("Cancelled", "Proof cancelled", "Stopped waiting.")
        )
        assertNull(finishedNotificationText(s))
    }

    @Test fun failedSessionUsesTheStoredFailureVerbatim() {
        val s = ProveSession(
            state = JobState.FAILED,
            failure = FailureInfo("Unreachable", "Can't reach the proof server", "Connection refused")
        )
        assertEquals(
            "Can't reach the proof server" to "Connection refused",
            finishedNotificationText(s)
        )
    }

    @Test fun failedSessionWithoutFailureFallsBackToGenericTitleAndEmptyBody() {
        val s = ProveSession(state = JobState.FAILED)
        assertEquals("Proof failed" to "", finishedNotificationText(s))
    }

    @Test fun interruptedSessionSpeaksWithItsReconstructedFailure() {
        val s = ProveSession(
            state = JobState.INTERRUPTED,
            failure = FailureInfo("Interrupted", "Proof interrupted", "Android closed the app.")
        )
        assertEquals(
            "Proof interrupted" to "Android closed the app.",
            finishedNotificationText(s)
        )
    }

    @Test fun nonTerminalStatesFallIntoTheFailureBranch() {
        // The service only calls this after the session stops running, but
        // the else branch is the contract: IDLE/PROVING get the fallback,
        // never a DONE wording and never silence.
        assertEquals("Proof failed" to "", finishedNotificationText(ProveSession(state = JobState.IDLE)))
        assertEquals("Proof failed" to "", finishedNotificationText(ProveSession(state = JobState.PROVING)))
    }
}
