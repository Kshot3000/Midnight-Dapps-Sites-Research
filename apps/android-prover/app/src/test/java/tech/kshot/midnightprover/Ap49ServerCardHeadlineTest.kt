package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

/**
 * CLAUDE-AP-49: pin [serverCardHeadline], the headline text the
 * server card actually displays. AP-18 pins [ServerHealth.headline]
 * itself, but the card's visible text overrode it inline in the
 * composable for one case, untestable on the JVM:
 *  - First CHECKING attempt (attempt <= 1, including the default
 *    attempt 0) shows the generic [Copy.STATUS_CHECKING] wording,
 *    which is deliberately different from the headline's own
 *    "Checking proof server…" — pinning both strings guards
 *    against a future "unify the wording" edit silently changing
 *    what the card shows.
 *  - A CHECKING retry (attempt > 1) shows the headline, so the
 *    user sees the retry count.
 *  - Every other kind shows its headline unchanged, including
 *    ERROR with a failure title and ERROR with no status at all.
 */
class Ap49ServerCardHeadlineTest {

    @Test fun firstCheckingAttemptShowsTheGenericCheckingWording() {
        assertEquals(
            Copy.STATUS_CHECKING,
            serverCardHeadline(ServerHealth(HealthKind.CHECKING, attempt = 0, maxAttempts = 4))
        )
        assertEquals(
            Copy.STATUS_CHECKING,
            serverCardHeadline(ServerHealth(HealthKind.CHECKING, attempt = 1, maxAttempts = 4))
        )
        // The override is a real wording difference, not a no-op.
        assertNotEquals(
            ServerHealth(HealthKind.CHECKING, attempt = 1, maxAttempts = 4).headline,
            serverCardHeadline(ServerHealth(HealthKind.CHECKING, attempt = 1, maxAttempts = 4))
        )
    }

    @Test fun checkingRetryShowsTheHeadlineWithItsRetryCount() {
        assertEquals(
            "Retrying (2 of 4)…",
            serverCardHeadline(ServerHealth(HealthKind.CHECKING, attempt = 2, maxAttempts = 4))
        )
        assertEquals(
            "Retrying (3 of 4)…",
            serverCardHeadline(ServerHealth(HealthKind.CHECKING, attempt = 3, maxAttempts = 4))
        )
    }

    @Test fun everyOtherKindShowsItsHeadlineUnchanged() {
        val cases = listOf(
            HealthKind.UNKNOWN to "Not checked yet",
            HealthKind.ONLINE to "Proof server online",
            HealthKind.BUSY to "Proof server busy",
            HealthKind.NOT_READY to "Server not ready",
            HealthKind.WRONG_VERSION to "Unexpected server version",
            HealthKind.TIMEOUT to "The proof server timed out",
            HealthKind.UNENCRYPTED to "Server is not using https",
            HealthKind.OFFLINE to "Proof server offline"
        )
        for ((kind, expected) in cases) {
            assertEquals("headline for $kind", expected, serverCardHeadline(ServerHealth(kind = kind)))
        }
    }

    @Test fun errorShowsTheFailureTitleOrTheFallback() {
        val withFailure = ServerHealth.from(
            ServerStatus(reachable = true, failure = ProveException.Http(500, "boom"))
        )
        assertEquals("Server error (HTTP 500)", serverCardHeadline(withFailure))
        assertEquals("Server error", serverCardHeadline(ServerHealth(HealthKind.ERROR, status = null)))
    }
}
