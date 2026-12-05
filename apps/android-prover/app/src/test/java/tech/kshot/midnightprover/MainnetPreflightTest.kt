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
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

/**
 * SOL-AP-2 mainnet-candidate preflight: prove(mainnetCandidate = true)
 * gates on a ready local 9.0.2 server with V3 support BEFORE the payload
 * leaves the phone — and the gate keeps the distinct failure kinds
 * distinct. An unreachable server is Unreachable and a full queue is
 * QueueFull, exactly as on the testnet path; only a reachable server
 * that fails the gate itself (wrong version, not ready, no V3) is a
 * BadResponse. (The collapse of every preflight failure into one
 * BadResponse was the real bug behind the red mainnet-flavor suite.)
 */
class MainnetPreflightTest {
    private lateinit var server: MockWebServer
    private val proof = ProofFormat.PROOF_HEADER_TEXT.toByteArray() + ByteArray(32) { it.toByte() }

    @Before fun setUp() { server = MockWebServer(); server.start() }
    @After fun tearDown() { server.shutdown() }

    private val numericUrl get() = "http://127.0.0.1:${server.port}"

    private fun client(url: String = numericUrl) = ProofServerClient(
        url, ClientTimeouts(connectMs = 2_000, statusReadMs = 2_000, proveReadMs = 3_000)
    )

    private fun route(
        version: String = "9.0.2",
        proofVersions: String = "[\"V2\", \"V3\"]",
        ready: MockResponse = MockResponse().setBody("""{"status":"ok","jobsProcessing":0,"jobsPending":0,"jobCapacity":10}"""),
        prove: MockResponse = MockResponse().setBody(Buffer().write(proof))
    ) {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = when (request.path) {
                "/version" -> MockResponse().setBody(version)
                "/proof-versions" -> MockResponse().setBody(proofVersions)
                "/ready" -> ready
                "/prove" -> prove
                else -> MockResponse().setResponseCode(404)
            }
        }
    }

    private suspend fun assertProveThrows(kind: Class<out ProveException>, c: ProofServerClient = client()) {
        try {
            c.prove(Fixtures.dustSpend, mainnetCandidate = true)
            fail("expected ${kind.simpleName}")
        } catch (e: ProveException) {
            assertEquals(kind, e.javaClass)
        }
    }

    @Test fun unreachableKeepsItsKind() = runBlocking {
        assertProveThrows(ProveException.Unreachable::class.java, client("http://127.0.0.1:1"))
    }

    @Test fun statusSweep429IsQueueFull() = runBlocking {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = MockResponse().setResponseCode(429)
        }
        assertProveThrows(ProveException.QueueFull::class.java)
    }

    @Test fun readyBusyIsQueueFull() = runBlocking {
        route(ready = MockResponse().setBody("""{"status":"busy","jobsProcessing":1,"jobsPending":10,"jobCapacity":10}"""))
        assertProveThrows(ProveException.QueueFull::class.java)
    }

    @Test fun wrongServerVersionIsBadResponse() = runBlocking {
        route(version = "9.0.1")
        assertProveThrows(ProveException.BadResponse::class.java)
    }

    @Test fun missingV3IsBadResponse() = runBlocking {
        route(proofVersions = "[\"V2\"]")
        assertProveThrows(ProveException.BadResponse::class.java)
    }

    @Test fun happyPathProvesAfterPreflight() = runBlocking {
        route()
        val bytes = client().prove(Fixtures.dustSpend, mainnetCandidate = true)
        assertTrue(bytes.contentEquals(proof))
    }

    @Test fun preflightHttpFailureKeepsKindButHidesServerBody() = runBlocking {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse =
                if (request.path == "/version") MockResponse().setResponseCode(500).setBody("raw-server-secret-detail")
                else MockResponse().setResponseCode(404)
        }
        try {
            client().prove(Fixtures.dustSpend, mainnetCandidate = true)
            fail("expected Http")
        } catch (e: ProveException) {
            assertEquals(ProveException.Http::class.java, e.javaClass)
            assertEquals(500, (e as ProveException.Http).code)
            assertFalse(e.message!!.contains("raw-server-secret-detail"))
        }
    }

    @Test fun namedLoopbackIsRefusedBeforeAnyRequest() = runBlocking {
        route()
        assertProveThrows(
            ProveException.BadResponse::class.java,
            client("http://localhost:${server.port}")
        )
        assertEquals(0, server.requestCount)
    }
}
