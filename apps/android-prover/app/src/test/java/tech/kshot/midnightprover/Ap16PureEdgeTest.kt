package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-16: pure-logic edges that were only ever exercised indirectly
 * (through the engine, the ViewModel or a screenshot), pinned directly so a
 * regression in the flattening / precedence / parsing rules fails here first.
 * Tests only — no app code changes.
 */
class FailureInfoFromTest {
    /** A ProveException flattens to its own class name, title and message —
     *  this is the form that survives process death in the session store. */
    @Test fun proveExceptionKeepsKindTitleAndMessage() {
        val f = FailureInfo.from(ProveException.QueueFull())
        assertEquals("QueueFull", f.kind)
        assertEquals("Server queue is full", f.title)
        assertEquals("The proof server refused the job (HTTP 429). Wait for running jobs to finish, then retry.", f.message)
    }

    @Test fun rejectedKeepsTheServersOwnMessage() {
        val f = FailureInfo.from(ProveException.Rejected("bad header"))
        assertEquals("Rejected", f.kind)
        assertEquals("The server rejected this payload", f.title)
        assertEquals("bad header", f.message)
    }

    /** Anything that is not a ProveException is "Unexpected" with the
     *  generic headline; its own message is kept when it has one. */
    @Test fun unexpectedThrowableUsesGenericTitleAndOwnMessage() {
        val f = FailureInfo.from(IllegalStateException("disk full"))
        assertEquals("Unexpected", f.kind)
        assertEquals("Something went wrong", f.title)
        assertEquals("disk full", f.message)
    }

    /** With no message at all, the fallback is the exception's class name —
     *  the persisted failure detail must never be blank or the text "null". */
    @Test fun unexpectedThrowableWithoutMessageFallsBackToClassName() {
        val f = FailureInfo.from(RuntimeException())
        assertEquals("Unexpected", f.kind)
        assertEquals("RuntimeException", f.message)
    }
}

class ProveSessionDerivedTest {
    @Test fun proofBytesIsHalfTheHexLength() {
        assertEquals(0, ProveSession(proofHex = "").proofBytes)
        assertEquals(3, ProveSession(proofHex = "00ffaa").proofBytes)
    }

    /** No start time means no elapsed time, whatever the finish time says. */
    @Test fun elapsedIsZeroWhenNeverStarted() {
        assertEquals(0.0, ProveSession(startedAtMillis = 0, finishedAtMillis = 5_000).elapsedSeconds, 0.0)
    }

    /** A finished session reports finish − start, in seconds. */
    @Test fun elapsedUsesFinishTimeWhenFinished() {
        val s = ProveSession(startedAtMillis = 1_000, finishedAtMillis = 3_500)
        assertEquals(2.5, s.elapsedSeconds, 0.0)
    }

    @Test fun isRunningOnlyWhileProving() {
        assertTrue(ProveSession(state = JobState.PROVING).isRunning)
        assertFalse(ProveSession(state = JobState.DONE).isRunning)
        assertFalse(ProveSession(state = JobState.IDLE).isRunning)
    }

    /** The payload inspector is only consulted for a non-empty payload:
     *  an empty payload has no info, a real one reports its circuit. */
    @Test fun infoIsNullForEmptyPayloadAndPresentForRealOne() {
        assertNull(ProveSession(payloadHex = "").info)
        val info = ProveSession(payloadHex = Fixtures.dustSpendHex).info
        assertEquals("midnight/dust/spend", info?.keyLocation)
    }
}

class JobRecordOutcomePrecedenceTest {
    private val base = JobRecord(0, "u", "p", success = false, durationSeconds = 1.0, detail = "")

    /** INTERRUPTED on its own (the fourth outcome) — previously only seen
     *  through the engine's process-death recovery, never pinned directly. */
    @Test fun interruptedAloneIsInterrupted() {
        assertEquals("INTERRUPTED", base.copy(interrupted = true).outcome)
    }

    /** Precedence: success beats every flag, and cancelled beats
     *  interrupted — a job the user stopped is CANCELLED even if the
     *  record also carries the interrupted flag. */
    @Test fun successAndCancelledWinOverInterrupted() {
        assertEquals("PROVEN", base.copy(success = true, cancelled = true, interrupted = true).outcome)
        assertEquals("CANCELLED", base.copy(cancelled = true, interrupted = true).outcome)
    }
}

class ReadyFieldsDefaultsTest {
    /** An empty (or unrelated) body parses to the defaults: no status, no
     *  jobs, and a null capacity — never a crash or a guessed capacity. */
    @Test fun emptyBodyGivesDefaults() {
        val r = ReadyFields.parse("")
        assertEquals("", r.status)
        assertEquals(0, r.jobsProcessing)
        assertEquals(0, r.jobsPending)
        assertEquals(null, r.jobCapacity)
    }

    /** A field that is present but not a plain number is ignored, not
     *  mis-parsed: a quoted capacity is not a capacity. */
    @Test fun quotedNumbersAreNotParsedAsInts() {
        val r = ReadyFields.parse("""{"status":"ok","jobCapacity":"10","jobsPending":3}""")
        assertEquals("ok", r.status)
        assertEquals(null, r.jobCapacity)
        assertEquals(3, r.jobsPending)
    }

    /** Whitespace around the colon is tolerated, matching the server's
     *  pretty-printed variants. */
    @Test fun whitespaceAroundColonIsTolerated() {
        val r = ReadyFields.parse("""{ "status" : "busy" , "jobsProcessing" : 2 }""")
        assertEquals("busy", r.status)
        assertEquals(2, r.jobsProcessing)
    }
}

class PayloadInspectorPrecedenceTest {
    /** When a built-in circuit tag appears BEFORE a contract tag, the
     *  built-in wins — the mirror of the contract-first case in
     *  PayloadInspectorTest, which is the only direction pinned until now. */
    @Test fun builtinBeforeContractWins() {
        val addr = "006db7d9f54cc92cb4e614983830c30c849abc0feef729b4c11179c556ea3bfd"
        val text = PayloadInspector.PROVE_HEADER + "midnight/dust/spend\u0001contract:$addr/storeMessage"
        val info = PayloadInspector.inspect(text.toByteArray(Charsets.ISO_8859_1))
        assertEquals("midnight/dust/spend", info.keyLocation)
        assertEquals("dust/spend", info.circuitName)
        assertNull(info.contractAddress)
        assertEquals("Built-in ledger circuit", info.kindLabel)
    }

    /** inspectHex on a valid payload returns its info; on an empty input
     *  (validation error) it returns null instead of inspecting nothing. */
    @Test fun inspectHexValidAndEmpty() {
        assertEquals(1509, PayloadInspector.inspectHex(Fixtures.dustSpendHex)?.sizeBytes)
        assertNull(PayloadInspector.inspectHex(""))
    }

    /** A PayloadInfo with a non-midnight key location and no contract
     *  address is the generic "Circuit" kind. */
    @Test fun genericKindLabel() {
        val info = PayloadInfo(
            headerOk = true, keyLocation = "custom/thing", circuitName = "thing",
            contractAddress = null, carriesProverKey = false, sizeBytes = 4
        )
        assertEquals("Circuit", info.kindLabel)
        assertEquals("Unknown circuit", info.copy(keyLocation = null).kindLabel)
    }
}

class ServerStatusQueueEdgeTest {
    /** Capacity zero means "no capacity published", not "queue full":
     *  the pending-at-capacity rule only fires for a positive capacity. */
    @Test fun zeroOrMissingCapacityIsNeverFullByCount() {
        assertFalse(ServerStatus(reachable = true, jobsPending = 5, jobCapacity = 0).queueFull)
        assertFalse(ServerStatus(reachable = true, jobsPending = 5, jobCapacity = null).queueFull)
        assertFalse(ServerStatus(reachable = true, jobsPending = 9, jobCapacity = 10).queueFull)
        assertTrue(ServerStatus(reachable = true, jobsPending = 11, jobCapacity = 10).queueFull)
    }

    @Test fun versionMatchesOnlyTheExpectedVersion() {
        assertTrue(ServerStatus(reachable = true, version = "9.0.2").versionMatches)
        assertFalse(ServerStatus(reachable = true, version = "9.0.1").versionMatches)
        assertFalse(ServerStatus(reachable = true, version = null).versionMatches)
    }
}
