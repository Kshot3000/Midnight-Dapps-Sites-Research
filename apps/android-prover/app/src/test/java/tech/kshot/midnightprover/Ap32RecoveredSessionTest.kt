package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Test

/**
 * CLAUDE-AP-32: pin the process-death recovery decision that used to
 * live inline in ProveEngine.recover — a session still PROVING when
 * the process died becomes INTERRUPTED at the recovery moment with
 * the interrupted failure, its payload kept for a one-tap retry;
 * every other state loads unchanged. The supplied clock makes the
 * finish time deterministic; these tests keep the extraction
 * behaviour-identical.
 */
class Ap32RecoveredSessionTest {

    private val now = 1_700_000_123_000L

    @Test fun provingBecomesInterruptedAtTheRecoveryMoment() {
        val r = recoveredSession(
            ProveSession(
                state = JobState.PROVING,
                payloadHex = "00ff",
                serverUrl = "http://127.0.0.1:6300",
                startedAtMillis = 1_000L
            ),
            now
        )
        assertEquals(JobState.INTERRUPTED, r.state)
        assertEquals(now, r.finishedAtMillis)
        assertEquals("Interrupted", r.failure?.kind)
        assertEquals("Proof interrupted", r.failure?.title)
        assertEquals(Copy.ERR_INTERRUPTED, r.failure?.message)
    }

    @Test fun provingKeepsPayloadServerStartAndProofForRetry() {
        val r = recoveredSession(
            ProveSession(
                state = JobState.PROVING,
                payloadHex = "aabbcc",
                serverUrl = "https://prover.example.org:6300",
                startedAtMillis = 42L,
                proofHex = "ddeeff"
            ),
            now
        )
        assertEquals("aabbcc", r.payloadHex)
        assertEquals("https://prover.example.org:6300", r.serverUrl)
        assertEquals(42L, r.startedAtMillis)
        assertEquals("ddeeff", r.proofHex)
    }

    @Test fun provingReplacesAnyStoredFailure() {
        // A proving session should carry no failure, but the pre-extraction
        // copy overwrote it unconditionally — pinned deliberately.
        val stale = FailureInfo("Timeout", "Timed out", "old")
        val r = recoveredSession(
            ProveSession(state = JobState.PROVING, startedAtMillis = 1L, failure = stale),
            now
        )
        assertEquals("Interrupted", r.failure?.kind)
        assertEquals(Copy.ERR_INTERRUPTED, r.failure?.message)
    }

    @Test fun nonProvingStatesLoadUnchanged() {
        for (state in listOf(JobState.IDLE, JobState.DONE, JobState.FAILED, JobState.CANCELLED, JobState.INTERRUPTED)) {
            val s = ProveSession(
                state = state,
                payloadHex = "00ff",
                serverUrl = "http://127.0.0.1:6300",
                startedAtMillis = 10L,
                finishedAtMillis = 20L,
                proofHex = "99",
                failure = FailureInfo("QueueFull", "Queue is full", "try again later")
            )
            val r = recoveredSession(s, now)
            assertEquals("state $state must load unchanged", s, r)
            assertSame("state $state must not be copied", s, r)
            assertEquals(20L, r.finishedAtMillis)
            assertEquals("QueueFull", r.failure?.kind)
        }
    }

    @Test fun alreadyInterruptedKeepsItsOriginalFinishTime() {
        // Recovery must not re-stamp a session a previous launch already
        // interrupted — its finish time is evidence of when it died.
        val s = ProveSession(state = JobState.INTERRUPTED, startedAtMillis = 5L, finishedAtMillis = 7L)
        assertEquals(7L, recoveredSession(s, now).finishedAtMillis)
    }
}
