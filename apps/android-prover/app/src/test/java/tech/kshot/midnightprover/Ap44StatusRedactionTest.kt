package tech.kshot.midnightprover

import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/**
 * CLAUDE-AP-44 — Sol's PR #633 re-verification (item 4, FAIL) found two
 * status-path gaps, both present on main: the /ready sweep did not classify
 * unexpected HTTP errors, and the server card could render a raw server
 * error body. These tests pin the fix on the status path only; the prove
 * path's classified errors (including the 400 server parser message) are
 * unchanged.
 */
class Ap44StatusRedactionTest {
    private lateinit var server: MockWebServer

    @Before fun setUp() { server = MockWebServer(); server.start() }
    @After fun tearDown() { server.shutdown() }

    private fun client() = ProofServerClient(
        server.url("/").toString().trimEnd('/'),
        ClientTimeouts(connectMs = 2000, statusReadMs = 2000, proveReadMs = 3000)
    )

    private fun route(version: MockResponse, ready: MockResponse) {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = when (request.path) {
                "/version" -> version
                "/proof-versions" -> MockResponse().setBody("[\"V2\", \"V3\"]")
                "/ready" -> ready
                else -> MockResponse().setResponseCode(404)
            }
        }
    }

    private fun okReady() = MockResponse().setBody("""{"status":"ok","jobCapacity":10}""")

    /** A bare 429 on /ready is the queue-full state, classified — it must not
     *  fall through as a parsed body with ready=false and no failure. */
    @Test fun ready429IsQueueFull() = runBlocking {
        route(MockResponse().setBody("9.0.2"), MockResponse().setResponseCode(429).setBody("SECRET-BODY"))
        val s = client().status()
        assertTrue(s.reachable); assertFalse(s.ready)
        assertTrue("expected QueueFull, got ${s.failure}", s.failure is ProveException.QueueFull)
        assertFalse(s.failure!!.message!!.contains("SECRET-BODY"))
    }

    /** A 500 on /ready is an Http failure carrying its code and no body. */
    @Test fun ready500IsHttpFailureWithoutBody() = runBlocking {
        route(MockResponse().setBody("9.0.2"), MockResponse().setResponseCode(500).setBody("SECRET-BODY"))
        val s = client().status()
        assertTrue(s.reachable); assertFalse(s.ready)
        val f = s.failure
        assertTrue("expected Http, got $f", f is ProveException.Http)
        assertEquals(500, (f as ProveException.Http).code)
        assertFalse(f.message!!.contains("SECRET-BODY"))
    }

    /** The server's own 503 busy report on /ready still drives the BUSY
     *  card with no failure attached (pre-AP-44 behaviour, preserved). */
    @Test fun ready503BusyStillBusyNotFailure() = runBlocking {
        route(
            MockResponse().setBody("9.0.2"),
            MockResponse().setResponseCode(503).setBody("""{"status":"busy","jobsProcessing":10,"jobsPending":0,"jobCapacity":10}""")
        )
        val s = client().status()
        assertTrue(s.reachable); assertFalse(s.ready)
        assertEquals("busy", s.readyStatus)
        assertEquals(null, s.failure)
        assertEquals(HealthKind.BUSY, ServerHealth.from(s).kind)
    }

    /** A 500 body from /version never reaches the server card: the status
     *  failure is an Http with the code only, and healthDetail (which renders
     *  the failure message for ERROR) contains no server-supplied text. */
    @Test fun version500BodyNeverSurfacesInCard() = runBlocking {
        route(MockResponse().setResponseCode(500).setBody("SECRET-BODY"), okReady())
        val s = client().status()
        val f = s.failure
        assertTrue("expected Http, got $f", f is ProveException.Http)
        assertEquals(500, (f as ProveException.Http).code)
        assertFalse(f.message!!.contains("SECRET-BODY"))
        val detail = healthDetail(ServerHealth.from(s), "http://127.0.0.1:6300")
        assertFalse(detail.contains("SECRET-BODY"))
    }

    /** A 400 from a status route is not a payload rejection: its sanitised
     *  server message is still server-supplied text, so the status path
     *  redacts it to a plain Http failure with no body. */
    @Test fun version400BodyRedactedToHttp() = runBlocking {
        route(MockResponse().setResponseCode(400).setBody("SECRET-BODY"), okReady())
        val s = client().status()
        val f = s.failure
        assertTrue("expected Http, got $f", f is ProveException.Http)
        assertFalse(f!!.message!!.contains("SECRET-BODY"))
    }

    /** redactStatusFailure itself: fixed-text failures pass through by
     *  identity, Http keeps only its code, Rejected becomes Http 400. */
    @Test fun redactStatusFailureMapping() {
        val queue = ProveException.QueueFull()
        assertTrue(ProofServerClient.redactStatusFailure(queue) === queue)
        val busy = ProveException.Busy()
        assertTrue(ProofServerClient.redactStatusFailure(busy) === busy)
        val http = ProofServerClient.redactStatusFailure(ProveException.Http(502, "SECRET-BODY"))
        assertTrue(http is ProveException.Http)
        assertEquals(502, (http as ProveException.Http).code)
        assertFalse(http.message!!.contains("SECRET-BODY"))
        val rejected = ProofServerClient.redactStatusFailure(ProveException.Rejected("SECRET-BODY"))
        assertTrue(rejected is ProveException.Http)
        assertFalse(rejected.message!!.contains("SECRET-BODY"))
    }
}
