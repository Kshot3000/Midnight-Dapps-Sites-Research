package tech.kshot.midnightprover

import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import okhttp3.mockwebserver.SocketPolicy
import okio.Buffer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import java.io.IOException
import java.io.InterruptedIOException
import java.net.ServerSocket
import java.util.concurrent.TimeUnit
import kotlin.coroutines.cancellation.CancellationException

/** Client behaviour against a scripted HTTP server: every failure class gets its own exception. */
class ProofServerClientTest {
    private lateinit var server: MockWebServer
    private val proof = ProofFormat.PROOF_HEADER_TEXT.toByteArray() + ByteArray(32) { it.toByte() }

    @Before fun setUp() { server = MockWebServer(); server.start() }
    @After fun tearDown() { server.shutdown() }

    private fun client(t: ClientTimeouts = ClientTimeouts(connectMs = 2000, statusReadMs = 2000, proveReadMs = 3000)) =
        ProofServerClient(server.url("/").toString().trimEnd('/'), t)

    private fun route(ready: MockResponse, version: String = "9.0.2") {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = when (request.path) {
                "/version" -> MockResponse().setBody(version)
                "/proof-versions" -> MockResponse().setBody("[\"V2\", \"V3\"]")
                "/ready" -> ready
                else -> MockResponse().setResponseCode(404)
            }
        }
    }

    @Test fun statusOnline() = runBlocking {
        route(MockResponse().setBody("""{"status":"ok","jobsProcessing":1,"jobsPending":0,"jobCapacity":10}"""))
        val s = client().status()
        assertTrue(s.reachable); assertTrue(s.ready); assertEquals("9.0.2", s.version); assertEquals(10, s.jobCapacity)
        assertEquals(HealthKind.ONLINE, ServerHealth.from(s).kind)
    }

    /** GROK-14 fix 4: /ready 503 busy → reachable, BUSY, never "unreachable". */
    @Test fun readyBusy503IsReachable() = runBlocking {
        route(MockResponse().setResponseCode(503).setBody("""{"status":"busy","jobsProcessing":10,"jobsPending":0,"jobCapacity":10}"""))
        val s = client().status()
        assertTrue(s.reachable); assertFalse(s.ready); assertEquals("busy", s.readyStatus)
        assertEquals(HealthKind.BUSY, ServerHealth.from(s).kind)
    }

    @Test fun nothingListeningIsOffline() = runBlocking {
        val port = ServerSocket(0).use { it.localPort }
        val s = ProofServerClient("http://127.0.0.1:$port").status()
        assertFalse(s.reachable)
        assertTrue(s.failure is ProveException.Unreachable)
    }

    /** A server that answers but errors (e.g. /version 500) is reachable with an
     *  Http failure — it must never be reported as offline/unreachable. */
    @Test fun statusHttpErrorIsReachableWithHttpFailure() = runBlocking {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = when (request.path) {
                "/version" -> MockResponse().setResponseCode(500).setBody("boom")
                else -> MockResponse().setBody("9.0.2")
            }
        }
        val s = client().status()
        assertTrue(s.reachable); assertFalse(s.ready)
        val f = s.failure
        assertTrue("expected Http failure, got $f", f is ProveException.Http)
        assertEquals(500, (f as ProveException.Http).code)
    }

    /** statusWithRetry stops at once on an HTTP error: the server is answering,
     *  so retrying cannot fix it (unlike busy/unreachable, which do retry). */
    @Test fun statusRetryStopsImmediatelyOnHttpError() = runBlocking {
        var versionCalls = 0
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = when (request.path) {
                "/version" -> { versionCalls++; MockResponse().setResponseCode(500).setBody("boom") }
                else -> MockResponse().setBody("9.0.2")
            }
        }
        val attempts = mutableListOf<Int>()
        val s = client().statusWithRetry(RetryPolicy(maxAttempts = 4, initialDelayMs = 5, maxDelayMs = 10)) { a, _ -> attempts += a }
        assertEquals(listOf(1), attempts)
        assertEquals(1, versionCalls)
        assertTrue(s.failure is ProveException.Http)
    }

    /** A 200 /ready whose body is not the expected JSON is not "ready":
     *  the status text falls back to the HTTP code and ready stays false. */
    @Test fun readyGarbageBodyIsNotReady() = runBlocking {
        route(MockResponse().setBody("not json"))
        val s = client().status()
        assertTrue(s.reachable); assertFalse(s.ready)
        assertEquals("HTTP 200", s.readyStatus)
        assertEquals(null, s.jobCapacity)
    }

    /** A status check that times out is OFFLINE with a Timeout failure — the
     *  server may exist but did not answer in time, so it is never reported
     *  reachable, and the health card gets its own TIMEOUT state. */
    @Test fun statusTimeoutIsOfflineWithTimeoutFailure() = runBlocking {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = when (request.path) {
                "/version" -> MockResponse().setHeadersDelay(2, TimeUnit.SECONDS).setBody("9.0.2")
                else -> MockResponse().setBody("9.0.2")
            }
        }
        val s = client(ClientTimeouts(connectMs = 2000, statusReadMs = 300, proveReadMs = 3000)).status()
        assertFalse(s.reachable); assertFalse(s.ready)
        assertTrue("expected Timeout failure, got ${s.failure}", s.failure is ProveException.Timeout)
        assertEquals(HealthKind.TIMEOUT, ServerHealth.from(s).kind)
    }

    /** A 503 on /version itself is a Busy failure (not /ready busy): the server
     *  IS answering, so the status stays reachable, and statusWithRetry keeps
     *  trying — unlike an HTTP error, which stops it at once (AP-11) — until
     *  the server recovers and reports ready. */
    @Test fun statusBusyFailureRetriesUntilReady() = runBlocking {
        var versionCalls = 0
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = when (request.path) {
                "/version" -> if (++versionCalls < 3) MockResponse().setResponseCode(503).setBody("busy")
                              else MockResponse().setBody("9.0.2")
                "/proof-versions" -> MockResponse().setBody("[\"V2\", \"V3\"]")
                "/ready" -> MockResponse().setBody("""{"status":"ok","jobCapacity":10}""")
                else -> MockResponse().setResponseCode(404)
            }
        }
        val attempts = mutableListOf<Int>()
        val s = client().statusWithRetry(RetryPolicy(maxAttempts = 4, initialDelayMs = 5, maxDelayMs = 10)) { a, _ -> attempts += a }
        assertEquals(listOf(1, 2, 3), attempts)
        assertEquals(3, versionCalls)
        assertTrue(s.reachable); assertTrue(s.ready); assertEquals(null, s.failure)
    }

    /** Proving against an address where nothing listens fails as Unreachable
     *  (connection refused), never as a Timeout — the two states give the user
     *  different advice, so the prove path must keep them distinct. */
    @Test fun proveNothingListeningIsUnreachable() = runBlocking {
        val port = ServerSocket(0).use { it.localPort }
        try {
            ProofServerClient("http://127.0.0.1:$port").prove(byteArrayOf(1, 2))
            fail("expected failure")
        } catch (e: ProveException) {
            assertTrue("expected Unreachable, got $e", e is ProveException.Unreachable)
        }
    }

    @Test fun statusRetriesWithBackoffUntilReady() = runBlocking {
        var readyCalls = 0
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = when (request.path) {
                "/ready" -> if (++readyCalls < 3) MockResponse().setResponseCode(503).setBody("""{"status":"busy"}""")
                            else MockResponse().setBody("""{"status":"ok","jobCapacity":10}""")
                else -> MockResponse().setBody("9.0.2")
            }
        }
        val attempts = mutableListOf<Pair<Int, Long>>()
        val s = client().statusWithRetry(RetryPolicy(maxAttempts = 4, initialDelayMs = 10, maxDelayMs = 40)) { a, d -> attempts += a to d }
        assertTrue(s.ready)
        assertEquals(listOf(1 to 0L, 2 to 10L, 3 to 20L), attempts)
    }

    @Test fun statusRetryGivesUpAfterMaxAttempts() = runBlocking {
        val port = ServerSocket(0).use { it.localPort }
        var n = 0
        val s = ProofServerClient("http://127.0.0.1:$port").statusWithRetry(RetryPolicy(3, 5, 10)) { _, _ -> n++ }
        assertEquals(3, n); assertFalse(s.reachable)
    }

    @Test fun provesAndSendsRawBinary() = runBlocking {
        server.enqueue(MockResponse().setBody(Buffer().write(proof)))
        val out = client().prove(Fixtures.dustSpend)
        assertTrue(out.contentEquals(proof))
        val req = server.takeRequest()
        assertEquals("POST", req.method); assertEquals("/prove", req.path)
        assertEquals("application/octet-stream", req.getHeader("Content-Type"))
        assertTrue(req.body.readByteArray().contentEquals(Fixtures.dustSpend))
    }

    private suspend fun expect(resp: MockResponse): ProveException {
        server.enqueue(resp)
        try { client().prove(byteArrayOf(1, 2)); fail("expected failure") } catch (e: ProveException) { return e }
        throw AssertionError()
    }

    @Test fun failureClasses() = runBlocking {
        val rejected = expect(MockResponse().setResponseCode(400).setBody("expected header tag 'midnight:(proof-preimage-versioned,…)', got 'garbage'"))
        assertTrue(rejected is ProveException.Rejected)
        assertTrue((rejected as ProveException.Rejected).serverMessage.startsWith("expected header tag"))
        assertTrue(expect(MockResponse().setResponseCode(429)) is ProveException.QueueFull)
        assertTrue(expect(MockResponse().setResponseCode(503)) is ProveException.Busy)
        assertTrue(expect(MockResponse().setResponseCode(500).setBody("x")) is ProveException.Http)
        assertTrue(expect(MockResponse().setBody("not a proof")) is ProveException.BadResponse)
    }

    @Test fun slowServerTimesOut() = runBlocking {
        server.enqueue(MockResponse().setBody(Buffer().write(proof)).setHeadersDelay(5, TimeUnit.SECONDS))
        try {
            client(ClientTimeouts(connectMs = 1000, statusReadMs = 1000, proveReadMs = 500)).prove(byteArrayOf(1))
            fail("expected timeout")
        } catch (e: ProveException) {
            assertTrue(e.toString(), e is ProveException.Timeout)
        }
    }

    @Test fun cancellationDropsTheRequestPromptly() = runBlocking {
        server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.NO_RESPONSE))
        val c = client(ClientTimeouts(proveReadMs = 60_000))
        val job = async { runCatching { c.prove(byteArrayOf(1)) } }
        delay(300)
        val t0 = System.nanoTime()
        job.cancel()
        withTimeout(2_000) { job.join() }
        assertTrue("cancel took too long", (System.nanoTime() - t0) / 1_000_000 < 2_000)
        assertTrue(job.isCancelled)
    }

    /** A plain InterruptedIOException (not a SocketTimeoutException, which is
     *  its subclass and must keep winning the Timeout branch — GROK-17) is an
     *  interruption: Unreachable with the interrupted detail, never a Timeout. */
    @Test fun classifyIoInterruptedIsUnreachable() {
        val e = ProofServerClient.classifyIo(InterruptedIOException("interrupted"), "x", 60_000)
        assertTrue("expected Unreachable, got $e", e is ProveException.Unreachable)
        assertEquals("The request was interrupted.", e.message)
    }

    /** Any other IOException falls back to Unreachable carrying its own
     *  message; with no message it carries the exception's class name, so the
     *  user-facing detail is never blank or "null". */
    @Test fun classifyIoGenericIoFallback() {
        val withMsg = ProofServerClient.classifyIo(IOException("socket closed"), "x", 1)
        assertTrue(withMsg is ProveException.Unreachable)
        assertEquals("socket closed", withMsg.message)
        val noMsg = ProofServerClient.classifyIo(IOException(), "x", 1)
        assertTrue(noMsg is ProveException.Unreachable)
        assertEquals("IOException", noMsg.message)
    }

    /** A 400 whose body sanitises to nothing (blank / non-printables only)
     *  keeps an empty serverMessage but its displayed message falls back to
     *  "HTTP 400 with no message." — the user never sees an empty rejection. */
    @Test fun rejectedBlankBodyUsesFallbackMessage() {
        val e = ProofServerClient.classifyHttp(400, "  \u0000\u0007 ")
        assertTrue("expected Rejected, got $e", e is ProveException.Rejected)
        assertEquals("", (e as ProveException.Rejected).serverMessage)
        assertEquals("HTTP 400 with no message.", e.message)
    }

    /** The Http failure's detail is the body capped at 300 characters, or
     *  "no message" when the body is blank — a huge error page must not flood
     *  the failure card, and an empty one must not read as a blank detail. */
    @Test fun httpErrorBodyBlankAndTruncated() {
        val blank = ProofServerClient.classifyHttp(500, "")
        assertTrue(blank is ProveException.Http)
        assertTrue("expected no-message fallback, got: ${blank.message}", blank.message!!.endsWith("no message"))
        val long = ProofServerClient.classifyHttp(502, "x".repeat(400))
        assertTrue(long is ProveException.Http)
        assertEquals(300, long.message!!.count { it == 'x' })
    }

    /** sanitizeServerMessage also strips non-ASCII (>126) characters, trims,
     *  and caps the result at 400 characters, while keeping tab/newline —
     *  the control-character stripping itself is pinned in RejectedBodyTest. */
    @Test fun sanitizeStripsNonAsciiTrimsAndCaps() {
        assertEquals("caf  ok", ProofServerClient.sanitizeServerMessage("  café ☃ ok  "))
        assertEquals("a\tb\nc", ProofServerClient.sanitizeServerMessage("a\tb\nc"))
        assertEquals(400, ProofServerClient.sanitizeServerMessage("a".repeat(500)).length)
    }

    @Test fun cancelProveDisconnects() = runBlocking {
        server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.NO_RESPONSE))
        val c = client(ClientTimeouts(proveReadMs = 60_000))
        val job = async { runCatching { c.prove(byteArrayOf(1)) } }
        delay(300)
        c.cancelProve()
        val r = withTimeout(3_000) { job.await() }
        assertTrue(r.isFailure)
        assertFalse(r.exceptionOrNull() is CancellationException)
    }
}
