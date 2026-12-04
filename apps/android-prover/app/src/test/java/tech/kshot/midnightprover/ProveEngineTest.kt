package tech.kshot.midnightprover

import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.SocketPolicy
import okio.Buffer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** Engine lifecycle, persistence and process-death recovery (Robolectric for SharedPreferences/files). */
@RunWith(AndroidJUnit4::class)
class ProveEngineTest {
    private lateinit var server: MockWebServer
    private lateinit var store: ProverStore
    private val proof = ProofFormat.PROOF_HEADER_TEXT.toByteArray() + ByteArray(40)

    @Before fun setUp() {
        server = MockWebServer(); server.start()
        store = ProverStore(ApplicationProvider.getApplicationContext())
    }
    @After fun tearDown() { server.shutdown() }

    /** The mainnet candidate accepts numeric loopback only, so its URL is 127.0.0.1, not localhost. */
    private val url get() = if (BuildConfig.MAINNET_CANDIDATE) "http://127.0.0.1:${server.port}"
        else server.url("/").toString().trimEnd('/')

    /** In the mainnet variant prove() preflights /version, /proof-versions and /ready first. */
    private fun enqueuePreflight() {
        if (!BuildConfig.MAINNET_CANDIDATE) return
        server.enqueue(MockResponse().setBody("9.0.2"))
        server.enqueue(MockResponse().setBody("[\"V3\"]"))
        server.enqueue(MockResponse().setBody("""{"status":"ok","jobsProcessing":0,"jobsPending":0,"jobCapacity":10}"""))
    }

    private fun ProveEngine.awaitDone() = runBlocking { withTimeout(5_000) { session.first { !it.isRunning } } }

    @Test fun successIsRecordedAndPersisted() {
        enqueuePreflight()
        server.enqueue(MockResponse().setBody(Buffer().write(proof)))
        val engine = ProveEngine(store)
        assertTrue(engine.start(Fixtures.dustSpendHex, url, ClientTimeouts()))
        val done = engine.awaitDone()
        assertEquals(JobState.DONE, done.state)
        assertEquals(proof.size, done.proofBytes)
        assertEquals("midnight/dust/spend", engine.history.value.first().circuit)
        assertTrue(engine.history.value.first().success)
        // A fresh engine (new process) still has the result and the history —
        // except in the mainnet candidate, which persists nothing at all:
        // a fresh process there starts clean, and that is the boundary.
        val again = ProveEngine(store)
        if (BuildConfig.MAINNET_CANDIDATE) {
            assertEquals(JobState.IDLE, again.session.value.state)
            assertEquals(0, again.history.value.size)
        } else {
            assertEquals(JobState.DONE, again.session.value.state)
            assertEquals(done.proofHex, again.session.value.proofHex)
            assertEquals(1, again.history.value.size)
        }
    }

    @Test fun failureKeepsItsKind() {
        server.enqueue(MockResponse().setResponseCode(429))
        val engine = ProveEngine(store)
        engine.start(Fixtures.dustSpendHex, url, ClientTimeouts())
        val done = engine.awaitDone()
        assertEquals(JobState.FAILED, done.state)
        assertEquals("QueueFull", done.failure?.kind)
        assertEquals("FAILED", engine.history.value.first().outcome)
    }

    @Test fun cancelIsItsOwnOutcome() {
        server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.NO_RESPONSE))
        val engine = ProveEngine(store)
        engine.start(Fixtures.dustSpendHex, url, ClientTimeouts(proveReadMs = 60_000))
        Thread.sleep(200)
        engine.cancel()
        assertEquals(JobState.CANCELLED, engine.session.value.state)
        assertEquals("CANCELLED", engine.history.value.first().outcome)
        assertFalse(engine.start("zz", url, ClientTimeouts()))
    }

    @Test fun processDeathMidProveBecomesInterruptedWithPayloadKept() {
        server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.NO_RESPONSE))
        val engine = ProveEngine(store)
        engine.start(Fixtures.dustSpendHex, url, ClientTimeouts(proveReadMs = 60_000))
        if (BuildConfig.MAINNET_CANDIDATE) {
            // The candidate persists nothing, so a process death loses the
            // job entirely: no session on disk, nothing to mark interrupted,
            // no payload kept for a retry. That loss is the stated boundary.
            assertEquals(JobState.IDLE, store.loadSession().state)
            val revived = ProveEngine(store)
            assertEquals(JobState.IDLE, revived.session.value.state)
            assertEquals("", revived.session.value.payloadHex)
            assertTrue(revived.history.value.isEmpty())
            engine.cancel()
            return
        }
        assertEquals(JobState.PROVING, store.loadSession().state) // persisted synchronously
        // Simulate the process being killed: a new engine reads the same store.
        val revived = ProveEngine(store)
        val s = revived.session.value
        assertEquals(JobState.INTERRUPTED, s.state)
        assertEquals(Fixtures.dustSpendHex, s.payloadHex)
        assertEquals("Interrupted", s.failure?.kind)
        assertTrue(revived.history.value.isNotEmpty())
        assertEquals("INTERRUPTED", revived.history.value.first().outcome)
        engine.cancel()
    }

    @Test fun invalidPayloadFailsWithoutNetwork() {
        val engine = ProveEngine(store)
        assertFalse(engine.start("abc", url, ClientTimeouts()))
        assertEquals("Invalid", engine.session.value.failure?.kind)
        assertEquals(0, server.requestCount)
    }

    /** A second start while a job is running is refused BEFORE payload
     *  validation: even an invalid second payload must not replace the
     *  running session with a FAILED one, and no second request is sent. */
    @Test fun secondStartWhileProvingIsIgnored() {
        server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.NO_RESPONSE))
        val engine = ProveEngine(store)
        assertTrue(engine.start(Fixtures.dustSpendHex, url, ClientTimeouts(proveReadMs = 60_000)))
        Thread.sleep(200)
        assertFalse(engine.start("zz", url, ClientTimeouts()))
        assertEquals(JobState.PROVING, engine.session.value.state)
        assertEquals(Fixtures.dustSpendHex, engine.session.value.payloadHex)
        assertEquals(1, server.requestCount)
        engine.cancel()
    }

    /** dismiss() never disturbs a running job; once the job is terminal it
     *  clears the session (persisted) but keeps the recorded history. */
    @Test fun dismissWhileProvingIsNoOpAndAfterCancelClearsSessionOnly() {
        server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.NO_RESPONSE))
        val engine = ProveEngine(store)
        engine.start(Fixtures.dustSpendHex, url, ClientTimeouts(proveReadMs = 60_000))
        Thread.sleep(200)
        engine.dismiss()
        assertEquals(JobState.PROVING, engine.session.value.state)
        assertEquals(Fixtures.dustSpendHex, engine.session.value.payloadHex)
        engine.cancel()
        assertEquals(1, engine.history.value.size)
        engine.dismiss()
        val s = engine.session.value
        assertEquals(JobState.IDLE, s.state); assertEquals("", s.payloadHex); assertEquals("", s.proofHex)
        assertEquals(null, s.failure)
        assertEquals(1, engine.history.value.size)
        // The cleared session is what a fresh process would see, too.
        assertEquals(JobState.IDLE, ProveEngine(store).session.value.state)
    }

    /** clearHistory() empties the history in memory AND on disk, and does
     *  not touch the finished session or its proof. */
    @Test fun clearHistoryEmptiesPersistedHistoryButKeepsSession() {
        enqueuePreflight()
        server.enqueue(MockResponse().setBody(Buffer().write(proof)))
        val engine = ProveEngine(store)
        engine.start(Fixtures.dustSpendHex, url, ClientTimeouts())
        val done = engine.awaitDone()
        assertEquals(JobState.DONE, done.state); assertEquals(1, engine.history.value.size)
        engine.clearHistory()
        assertTrue(engine.history.value.isEmpty())
        assertEquals(JobState.DONE, engine.session.value.state)
        assertEquals(done.proofHex, engine.session.value.proofHex)
        val again = ProveEngine(store)
        assertTrue(again.history.value.isEmpty())
        // In the mainnet candidate the session was never persisted either.
        assertEquals(
            if (BuildConfig.MAINNET_CANDIDATE) JobState.IDLE else JobState.DONE,
            again.session.value.state
        )
    }

    /** History is capped at MAX_HISTORY when saved: the newest records
     *  (the head of the list) survive, the oldest beyond the cap are dropped. */
    @Test fun historyIsCappedAtFiftyOnSave() {
        val records = (1..55).map { i ->
            JobRecord(finishedAtMillis = i.toLong(), serverUrl = url, txPreview = "tx$i",
                success = true, durationSeconds = 1.0, detail = "d$i")
        }
        store.saveHistory(records)
        val loaded = store.loadHistory()
        if (BuildConfig.MAINNET_CANDIDATE) {
            // The candidate never writes history to disk, so there is
            // nothing to cap: a save is a no-op and a load is empty.
            assertTrue(loaded.isEmpty())
            return
        }
        assertEquals(ProverStore.MAX_HISTORY, loaded.size)
        assertEquals("tx1", loaded.first().txPreview)
        assertEquals("tx50", loaded.last().txPreview)
    }

    /** A corrupt stored history (damaged prefs, a partial write) loads as
     *  empty instead of crashing the engine on launch. */
    @Test fun corruptStoredHistoryLoadsAsEmpty() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        ctx.getSharedPreferences("prover", android.content.Context.MODE_PRIVATE)
            .edit().putString("history", "not json[{").commit()
        assertTrue(store.loadHistory().isEmpty())
        assertTrue(ProveEngine(store).history.value.isEmpty())
    }

    /** cancel() only acts on a running job: on an idle engine it changes
     *  nothing and records nothing, and after a job finishes it must not
     *  rewrite the terminal state or add a second history row. */
    @Test fun cancelWhenNotProvingIsNoOp() {
        val idle = ProveEngine(store)
        idle.cancel()
        assertEquals(JobState.IDLE, idle.session.value.state)
        assertTrue(idle.history.value.isEmpty())
        enqueuePreflight()
        server.enqueue(MockResponse().setBody(Buffer().write(proof)))
        val engine = ProveEngine(store)
        engine.start(Fixtures.dustSpendHex, url, ClientTimeouts())
        val done = engine.awaitDone()
        assertEquals(JobState.DONE, done.state); assertEquals(1, engine.history.value.size)
        engine.cancel()
        assertEquals(JobState.DONE, engine.session.value.state)
        assertEquals(done.proofHex, engine.session.value.proofHex)
        assertEquals(1, engine.history.value.size)
        assertEquals("PROVEN", engine.history.value.first().outcome)
    }

    /** The P0-5 settings guard on load: an off-phone http URL is reset to
     *  the loopback default even WITH the off-phone opt-in on — off-phone
     *  must be https, and the opt-in alone never makes plain http usable. */
    @Test fun storedOffPhoneHttpWithOptInStillResetsToDefault() {
        store.saveSettings(ProverSettings(baseUrl = "http://192.168.1.20:6300", allowOffPhone = true))
        assertEquals(ProofJobInput.DEFAULT_BASE_URL, store.loadSettings().baseUrl)
    }

    /** The same guard honours what it should: an off-phone https URL with
     *  the opt-in on survives a reload, and a loopback http URL needs no
     *  opt-in at all. */
    @Test fun storedHonouredUrlsSurviveLoad() {
        store.saveSettings(ProverSettings(baseUrl = "https://prover.example.org:6300", allowOffPhone = true))
        assertEquals("https://prover.example.org:6300", store.loadSettings().baseUrl)
        store.saveSettings(ProverSettings(baseUrl = "http://localhost:6300", allowOffPhone = false))
        assertEquals("http://localhost:6300", store.loadSettings().baseUrl)
    }

    /** A stored URL that is not a usable address at all (spaces, no host)
     *  is reset to the default on load instead of reaching the client. */
    @Test fun storedGarbageUrlResetsToDefault() {
        store.saveSettings(ProverSettings(baseUrl = "http://host name:6300", allowOffPhone = true))
        assertEquals(ProofJobInput.DEFAULT_BASE_URL, store.loadSettings().baseUrl)
    }

    /** Session persistence edges: an unknown stored job.state (written by
     *  a newer/older build or damaged prefs) loads as IDLE instead of
     *  crashing, and a stored failure reconstructs kind/title/message. */
    @Test fun corruptSessionStateLoadsAsIdleAndFailureReconstructs() {
        val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
        ctx.getSharedPreferences("prover", android.content.Context.MODE_PRIVATE)
            .edit().putString("job.state", "BOGUS").commit()
        assertEquals(JobState.IDLE, store.loadSession().state)
        store.saveSession(ProveSession(
            state = JobState.FAILED, payloadHex = "00ff", serverUrl = url,
            startedAtMillis = 10, finishedAtMillis = 20,
            failure = FailureInfo("QueueFull", "Queue is full", "try again later")
        ))
        val s = store.loadSession()
        if (BuildConfig.MAINNET_CANDIDATE) {
            // saveSession is a no-op in the candidate and loadSession never
            // reads the disk: the stored failure simply does not exist.
            assertEquals(JobState.IDLE, s.state)
            assertEquals("", s.payloadHex)
            assertEquals(null, s.failure)
            return
        }
        assertEquals(JobState.FAILED, s.state)
        assertEquals("00ff", s.payloadHex); assertEquals(url, s.serverUrl)
        assertEquals("QueueFull", s.failure?.kind)
        assertEquals("Queue is full", s.failure?.title)
        assertEquals("try again later", s.failure?.message)
    }

    @Test fun settingsRoundTrip() {
        store.saveSettings(ProverSettings(baseUrl = "https://10.0.0.2:6300", proveTimeoutMinutes = 30, reduceMotion = true, keepScreenOn = false, onboardingDone = true, allowOffPhone = true))
        val s = store.loadSettings()
        assertEquals("https://10.0.0.2:6300", s.baseUrl); assertEquals(30, s.proveTimeoutMinutes)
        assertTrue(s.reduceMotion); assertFalse(s.keepScreenOn); assertTrue(s.onboardingDone)
        // Off-phone URL without the opt-in is not honoured on load (P0-5).
        store.saveSettings(s.copy(allowOffPhone = false))
        assertEquals(ProofJobInput.DEFAULT_BASE_URL, store.loadSettings().baseUrl)
    }
}
