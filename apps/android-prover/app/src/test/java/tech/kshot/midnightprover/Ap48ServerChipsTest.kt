package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-48: pin [serverChips], the chip row under the server
 * card's headline. AP-46 pins the orb colour and AP-47 the detail
 * line, but the chips themselves lived inline in the composable,
 * untestable on the JVM. The branches carry facts the user acts on:
 *  - Chips appear only for a status that actually answered
 *    (reachable, no failure) — never for a missing, unreachable or
 *    failed status.
 *  - The version chip is the proof glow only on an exact 9.0.2
 *    match; any other (or missing) version is amber.
 *  - Capacity and latency chips appear only when the server
 *    reported those values.
 *  - The queue chip totals processing + pending and is amber only
 *    when the queue is full (busy, or pending at capacity).
 *  - The REMOTE chip appears only for an off-phone server — the
 *    warning that private inputs leave this phone.
 */
class Ap48ServerChipsTest {

    private fun ok(
        version: String? = "9.0.2",
        proofVersions: String? = "[\"V2\", \"V3\"]",
        readyStatus: String = "ok",
        jobsProcessing: Int = 0,
        jobsPending: Int = 0,
        jobCapacity: Int? = null,
        latencyMs: Long? = null,
        reachable: Boolean = true,
        failure: ProveException? = null
    ) = ServerStatus(
        reachable = reachable, version = version, proofVersions = proofVersions,
        ready = true, readyStatus = readyStatus, jobsProcessing = jobsProcessing,
        jobsPending = jobsPending, jobCapacity = jobCapacity, latencyMs = latencyMs,
        failure = failure
    )

    @Test fun noStatusMeansNoChips() {
        assertTrue(serverChips(null, offPhone = false).isEmpty())
        assertTrue(serverChips(null, offPhone = true).isEmpty())
    }

    @Test fun unreachableOrFailedStatusMeansNoChips() {
        assertTrue(serverChips(ok(reachable = false), offPhone = false).isEmpty())
        val failed = ok(failure = ProveException.Http(500, "boom"))
        assertTrue(serverChips(failed, offPhone = false).isEmpty())
    }

    @Test fun minimalAnsweredStatusShowsVersionProofsAndQueueOnly() {
        assertEquals(
            listOf(
                "v9.0.2" to MidnightPalette.ProofGlow,
                "Proofs V2, V3" to MidnightPalette.VioletText,
                "Queue 0" to MidnightPalette.Moonlight
            ),
            serverChips(ok(), offPhone = false)
        )
    }

    @Test fun versionChipIsAmberUnlessTheVersionMatchesExactly() {
        assertEquals(
            "v9.0.1" to MidnightPalette.WarningAmber,
            serverChips(ok(version = "9.0.1"), offPhone = false).first()
        )
        assertEquals(
            "v?" to MidnightPalette.WarningAmber,
            serverChips(ok(version = null), offPhone = false).first()
        )
    }

    @Test fun proofsChipFormatsTheReportedListAndDegradesToQuestionMark() {
        assertEquals(
            "Proofs ?" to MidnightPalette.VioletText,
            serverChips(ok(proofVersions = null), offPhone = false)[1]
        )
    }

    @Test fun capacityChipAppearsOnlyWhenReportedIncludingZero() {
        assertTrue(serverChips(ok(), offPhone = false).none { it.first.startsWith("Up to") })
        assertEquals(
            "Up to 4 jobs" to MidnightPalette.Moonlight,
            serverChips(ok(jobCapacity = 4), offPhone = false)[2]
        )
        assertEquals(
            "Up to 0 jobs" to MidnightPalette.Moonlight,
            serverChips(ok(jobCapacity = 0), offPhone = false)[2]
        )
    }

    @Test fun queueChipTotalsProcessingAndPending() {
        assertEquals(
            "Queue 5" to MidnightPalette.Moonlight,
            serverChips(ok(jobsProcessing = 2, jobsPending = 3), offPhone = false).last()
        )
    }

    @Test fun queueChipIsAmberOnlyWhenTheQueueIsFull() {
        // Busy ready-status is full regardless of the counts.
        assertEquals(
            MidnightPalette.WarningAmber,
            serverChips(ok(readyStatus = "busy"), offPhone = false).last().second
        )
        // Pending at capacity is full.
        assertEquals(
            MidnightPalette.WarningAmber,
            serverChips(ok(jobsPending = 4, jobCapacity = 4), offPhone = false)
                .first { it.first.startsWith("Queue") }.second
        )
        // A zero capacity never counts as full (the server's own rule).
        assertEquals(
            MidnightPalette.Moonlight,
            serverChips(ok(jobsPending = 0, jobCapacity = 0), offPhone = false)
                .first { it.first.startsWith("Queue") }.second
        )
    }

    @Test fun latencyChipAppearsOnlyWhenMeasuredIncludingZero() {
        assertTrue(serverChips(ok(), offPhone = false).none { it.first.endsWith(" ms") })
        assertEquals(
            "123 ms" to MidnightPalette.Moonlight,
            serverChips(ok(latencyMs = 123), offPhone = false).last()
        )
        assertEquals(
            "0 ms" to MidnightPalette.Moonlight,
            serverChips(ok(latencyMs = 0), offPhone = false).last()
        )
    }

    @Test fun remoteChipAppearsOnlyForAnOffPhoneServerAndComesLast() {
        assertTrue(serverChips(ok(), offPhone = false).none { it.first == "REMOTE" })
        assertEquals(
            "REMOTE" to MidnightPalette.WarningAmber,
            serverChips(ok(), offPhone = true).last()
        )
    }

    @Test fun fullRowKeepsItsDisplayOrder() {
        val chips = serverChips(
            ok(jobsProcessing = 1, jobsPending = 2, jobCapacity = 8, latencyMs = 42),
            offPhone = true
        )
        assertEquals(
            listOf("v9.0.2", "Proofs V2, V3", "Up to 8 jobs", "Queue 3", "42 ms", "REMOTE"),
            chips.map { it.first }
        )
    }
}
