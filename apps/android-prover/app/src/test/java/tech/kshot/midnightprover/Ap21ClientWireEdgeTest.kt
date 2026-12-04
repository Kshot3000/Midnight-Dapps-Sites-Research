package tech.kshot.midnightprover

import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import okio.Buffer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

/**
 * CLAUDE-AP-21: pin the remaining untested ProofServerClient wire edges —
 * the proof-header size boundary on the prove() success path, the status
 * sweep's atomic failure when a mid-sweep call errors, the /ready HTTP-code
 * gate, and statusWithRetry giving up on a persistently busy server.
 *
 * Tests only, against a scripted MockWebServer like ProofServerClientTest.
 */
class Ap21ClientWireEdgeTest {
    private lateinit var server: MockWebServer
    private val header = ProofFormat.PROOF_HEADER_TEXT.toByteArray(Charsets.US_ASCII)

    @Before fun setUp() { server = MockWebServer(); server.start() }
    @After fun tearDown() { server.shutdown() }

    private fun client() = ProofServerClient(
        server.url("/").toString().trimEnd('/'),
        ClientTimeouts(connectMs = 2000, statusReadMs = 2000, proveReadMs = 3000)
    )

    private fun route(ready: MockResponse, proofVersions: MockResponse = MockResponse().setBody("""["V2", "V3"]""")) {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = when (request.path) {
                "/version" -> MockResponse().setBody("9.0.2")
                "/proof-versions" -> proofVersions
                "/ready" -> ready
                else -> MockResponse().setResponseCode(404)
            }
        }
    }

    /** ProofFormat.isProof requires strictly more bytes than the header, so
     *  a 2xx /prove body that is exactly the header (nothing after it) is a
     *  BadResponse end-to-end — not an empty "proof" the app would save. */
    @Test fun proveHeaderOnlyBodyIsBadResponse() = runBlocking {
        server.enqueue(MockResponse().setBody(Buffer().write(header)))
        try {
            client().prove(byteArrayOf(1, 2))
            fail("expected BadResponse for a header-only body")
        } catch (e: ProveException) {
            assertTrue("expected BadResponse, got $e", e is ProveException.BadResponse)
        }
    }

    /** The other side of the boundary: header + a single payload byte is a
     *  proof, returned byte-for-byte. */
    @Test fun proveHeaderPlusOneByteSucceeds() = runBlocking {
        val minimal = header + byteArrayOf(0x42)
        server.enqueue(MockResponse().setBody(Buffer().write(minimal)))
        val out = client().prove(byteArrayOf(1, 2))
        assertTrue(out.contentEquals(minimal))
    }

    /** The status sweep is atomic: if /version answers but /proof-versions
     *  errors, the whole sweep reports the Http failure and no partial
     *  fields (version, proofVersions) leak into the returned status. */
    @Test fun statusMidSweepErrorFailsAtomically() = runBlocking {
        route(
            ready = MockResponse().setBody("""{"status":"ok","jobCapacity":10}"""),
            proofVersions = MockResponse().setResponseCode(500).setBody("boom")
        )
        val s = client().status()
        assertTrue(s.reachable); assertFalse(s.ready)
        assertTrue("expected Http failure, got ${s.failure}", s.failure is ProveException.Http)
        assertNull(s.version); assertNull(s.proofVersions); assertNull(s.latencyMs)
    }

    /** ready requires BOTH a 2xx /ready code and status "ok" in the body:
     *  a 404 whose body claims "ok" must not mark the server ready, though
     *  the parsed status text and job counts still surface for diagnosis. */
    @Test fun readyNon2xxWithOkBodyIsNotReady() = runBlocking {
        route(MockResponse().setResponseCode(404).setBody("""{"status":"ok","jobsProcessing":2,"jobsPending":1,"jobCapacity":10}"""))
        val s = client().status()
        assertTrue(s.reachable); assertFalse(s.ready)
        assertEquals("ok", s.readyStatus)
        assertEquals(2, s.jobsProcessing); assertEquals(1, s.jobsPending); assertEquals(10, s.jobCapacity)
    }

    /** A server that stays /ready-busy for every attempt makes
     *  statusWithRetry use all its attempts and return the last (busy)
     *  status — reachable but not ready — rather than throwing or
     *  reporting offline. */
    @Test fun statusRetryExhaustsAttemptsOnPersistentBusy() = runBlocking {
        var readyCalls = 0
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = when (request.path) {
                "/ready" -> { readyCalls++; MockResponse().setResponseCode(503).setBody("""{"status":"busy","jobCapacity":10}""") }
                else -> MockResponse().setBody("9.0.2")
            }
        }
        val attempts = mutableListOf<Int>()
        val s = client().statusWithRetry(RetryPolicy(maxAttempts = 4, initialDelayMs = 5, maxDelayMs = 10)) { a, _ -> attempts += a }
        assertEquals(listOf(1, 2, 3, 4), attempts)
        assertEquals(4, readyCalls)
        assertTrue(s.reachable); assertFalse(s.ready)
        assertEquals("busy", s.readyStatus); assertNull(s.failure)
        assertEquals(HealthKind.BUSY, ServerHealth.from(s).kind)
    }
}
