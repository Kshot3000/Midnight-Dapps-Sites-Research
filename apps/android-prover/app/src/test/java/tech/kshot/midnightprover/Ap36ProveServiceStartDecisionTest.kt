package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * CLAUDE-AP-36: pin the start-command decision that used to live
 * inline in ProveService.onStartCommand — the cancel action is
 * honoured first (running or not), a start while no job is running
 * stops the service instead of posting a spurious notification, and
 * any other start runs only while a job is running. These tests keep
 * the extraction behaviour-identical.
 */
class Ap36ProveServiceStartDecisionTest {

    @Test fun cancelActionIsThePinnedWireString() {
        // The notification's Cancel PendingIntent is built with this
        // exact action; a rename would silently break cancellation.
        assertEquals("tech.kshot.midnightprover.CANCEL", ProveService.ACTION_CANCEL)
    }

    @Test fun cancelWinsWhileAJobIsRunning() {
        assertEquals(
            ProveServiceStartDecision.CANCEL,
            proveServiceStartDecision(ProveService.ACTION_CANCEL, isRunning = true)
        )
    }

    @Test fun cancelWinsWhileNoJobIsRunning() {
        // Checked before the idle case in the pre-extraction code, so
        // a late cancel still reaches the engine rather than just
        // stopping the service.
        assertEquals(
            ProveServiceStartDecision.CANCEL,
            proveServiceStartDecision(ProveService.ACTION_CANCEL, isRunning = false)
        )
    }

    @Test fun plainStartRunsWhileAJobIsRunning() {
        assertEquals(
            ProveServiceStartDecision.RUN,
            proveServiceStartDecision(null, isRunning = true)
        )
        assertEquals(
            ProveServiceStartDecision.RUN,
            proveServiceStartDecision("android.intent.action.MAIN", isRunning = true)
        )
    }

    @Test fun plainStartStopsWhileNoJobIsRunning() {
        // A start while idle (or after the job finished) must not post
        // a spurious "Proof failed" notification.
        assertEquals(
            ProveServiceStartDecision.STOP,
            proveServiceStartDecision(null, isRunning = false)
        )
        assertEquals(
            ProveServiceStartDecision.STOP,
            proveServiceStartDecision("android.intent.action.MAIN", isRunning = false)
        )
    }

    @Test fun aLookalikeActionIsNotACancel() {
        // Only the exact action cancels; a trailing-space or
        // differently-cased lookalike falls through to the run/stop
        // branches like any other action.
        assertEquals(
            ProveServiceStartDecision.RUN,
            proveServiceStartDecision(ProveService.ACTION_CANCEL + " ", isRunning = true)
        )
        assertEquals(
            ProveServiceStartDecision.STOP,
            proveServiceStartDecision(ProveService.ACTION_CANCEL.lowercase(), isRunning = false)
        )
    }
}
