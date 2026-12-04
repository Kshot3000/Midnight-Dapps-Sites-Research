package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * CLAUDE-AP-23: pin the ongoing (in-progress) notification decision that
 * used to live inline in ProveService.ongoing — the title names the proof
 * server's host parsed from the session URL (generic "proof server" when
 * the URL has no readable host), and the body names the payload's circuit
 * key location (generic "proving payload" when no circuit can be read).
 * The extraction is behaviour-identical; these tests keep it that way.
 */
class Ap23OngoingNotificationTest {

    @Test fun runningSessionNamesHostAndCircuit() {
        val s = ProveSession(
            state = JobState.PROVING,
            payloadHex = Fixtures.dustSpendHex,
            serverUrl = "http://127.0.0.1:6300"
        )
        assertEquals(
            "Proving on 127.0.0.1" to "midnight/dust/spend · keep the proof server running",
            ongoingNotificationText(s)
        )
    }

    @Test fun hostnameUrlIsNamedByItsHostname() {
        val s = ProveSession(
            state = JobState.PROVING,
            payloadHex = Fixtures.dustSpendHex,
            serverUrl = "http://prover.lan:6300/some/path"
        )
        assertEquals(
            "Proving on prover.lan" to "midnight/dust/spend · keep the proof server running",
            ongoingNotificationText(s)
        )
    }

    @Test fun noPayloadFallsBackToGenericCircuitWording() {
        val s = ProveSession(state = JobState.PROVING, serverUrl = "http://localhost:6300")
        assertEquals(
            "Proving on localhost" to "proving payload · keep the proof server running",
            ongoingNotificationText(s)
        )
    }

    @Test fun payloadWithoutKeyLocationFallsBackToGenericCircuitWording() {
        // Bytes that parse as a payload but carry no readable key location.
        val s = ProveSession(
            state = JobState.PROVING,
            payloadHex = "deadbeef",
            serverUrl = "http://localhost:6300"
        )
        assertEquals(
            "Proving on localhost" to "proving payload · keep the proof server running",
            ongoingNotificationText(s)
        )
    }

    @Test fun emptyServerUrlFallsBackToGenericHostWording() {
        val s = ProveSession(state = JobState.PROVING, payloadHex = Fixtures.dustSpendHex)
        assertEquals(
            "Proving on proof server" to "midnight/dust/spend · keep the proof server running",
            ongoingNotificationText(s)
        )
    }

    @Test fun hostlessServerUrlFallsBackToGenericHostWording() {
        // A bare "host:port" parses as a URI scheme, not an authority, so
        // it has no host — the generic wording is the pinned behaviour.
        val s = ProveSession(
            state = JobState.PROVING,
            payloadHex = Fixtures.dustSpendHex,
            serverUrl = "localhost:6300"
        )
        assertEquals(
            "Proving on proof server" to "midnight/dust/spend · keep the proof server running",
            ongoingNotificationText(s)
        )
    }

    @Test fun malformedServerUrlFallsBackToGenericHostWording() {
        // A space makes URI parsing throw; runCatching must swallow it.
        val s = ProveSession(
            state = JobState.PROVING,
            payloadHex = Fixtures.dustSpendHex,
            serverUrl = "http://proof server:6300"
        )
        assertEquals(
            "Proving on proof server" to "midnight/dust/spend · keep the proof server running",
            ongoingNotificationText(s)
        )
    }
}
