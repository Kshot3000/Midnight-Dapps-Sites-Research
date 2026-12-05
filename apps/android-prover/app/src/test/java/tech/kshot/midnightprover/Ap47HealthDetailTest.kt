package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

/**
 * CLAUDE-AP-47: pin [healthDetail], the one-line explanation the
 * server card shows under the headline for each health state (it is
 * also half of the card's accessibility content description, so it
 * is what a screen reader announces). AP-18 pins kind / headline /
 * canProve and AP-46 pins the colour, but the detail line itself was
 * only spot-checked (BUSY in Grok17, one redaction case in AP-44).
 *
 * The branches carry distinct promises the user acts on:
 *  - CHECKING shows the URL on the first attempt — the address being
 *    polled — and switches to the backoff wording only on retries,
 *    so a first check never claims a retry that has not happened.
 *  - ONLINE echoes the URL (the server that answered).
 *  - OFFLINE names the URL inside the unreachable advice, so the
 *    user can spot a typo'd address.
 *  - WRONG_VERSION names the version the server actually reported,
 *    falling back to "?" when no status was captured.
 *  - ERROR surfaces the failure's own message, and degrades to an
 *    empty line (the headline still carries the title) when there
 *    is no status — never a placeholder invented here.
 */
class Ap47HealthDetailTest {

    private val url = "http://127.0.0.1:6300"

    private fun health(kind: HealthKind, status: ServerStatus? = null, attempt: Int = 0) =
        ServerHealth(kind = kind, status = status, attempt = attempt)

    @Test fun unknownSaysNotCheckedYet() {
        assertEquals(Copy.STATUS_NOT_CHECKED, healthDetail(health(HealthKind.UNKNOWN), url))
    }

    @Test fun checkingFirstAttemptShowsTheUrlBeingPolled() {
        assertEquals(url, healthDetail(health(HealthKind.CHECKING, attempt = 0), url))
        assertEquals(url, healthDetail(health(HealthKind.CHECKING, attempt = 1), url))
    }

    @Test fun checkingRetriesSwitchToTheBackoffWording() {
        val detail = healthDetail(health(HealthKind.CHECKING, attempt = 2), url)
        assertEquals("No answer yet — retrying with backoff.", detail)
        assertFalse(detail == url)
    }

    @Test fun onlineEchoesTheUrlThatAnswered() {
        assertEquals(url, healthDetail(health(HealthKind.ONLINE), url))
    }

    @Test fun busyAndNotReadyUseTheirCopy() {
        assertEquals(Copy.STATUS_BUSY, healthDetail(health(HealthKind.BUSY), url))
        assertEquals(Copy.STATUS_NOT_READY, healthDetail(health(HealthKind.NOT_READY), url))
    }

    @Test fun wrongVersionNamesTheReportedVersion() {
        val status = ServerStatus(reachable = true, version = "9.0.1")
        assertEquals(
            Copy.statusVersionMismatch("9.0.1"),
            healthDetail(health(HealthKind.WRONG_VERSION, status = status), url)
        )
    }

    @Test fun wrongVersionWithoutAStatusFallsBackToQuestionMark() {
        assertEquals(
            Copy.statusVersionMismatch("?"),
            healthDetail(health(HealthKind.WRONG_VERSION), url)
        )
        val noVersion = ServerStatus(reachable = true, version = null)
        assertEquals(
            Copy.statusVersionMismatch("?"),
            healthDetail(health(HealthKind.WRONG_VERSION, status = noVersion), url)
        )
    }

    @Test fun timeoutAndUnencryptedUseTheirCopy() {
        assertEquals(Copy.STATUS_TIMEOUT, healthDetail(health(HealthKind.TIMEOUT), url))
        assertEquals(Copy.STATUS_UNENCRYPTED, healthDetail(health(HealthKind.UNENCRYPTED), url))
    }

    @Test fun offlineNamesTheUrlInTheUnreachableAdvice() {
        assertEquals(Copy.statusUnreachable(url), healthDetail(health(HealthKind.OFFLINE), url))
    }

    @Test fun errorSurfacesTheFailureMessage() {
        val status = ServerStatus(
            reachable = false,
            failure = ProveException.Unreachable("connection refused")
        )
        assertEquals(
            "connection refused",
            healthDetail(health(HealthKind.ERROR, status = status), url)
        )
    }

    @Test fun errorWithoutAStatusIsAnEmptyLine() {
        assertEquals("", healthDetail(health(HealthKind.ERROR), url))
        val noFailure = ServerStatus(reachable = false, failure = null)
        assertEquals("", healthDetail(health(HealthKind.ERROR, status = noFailure), url))
    }
}
