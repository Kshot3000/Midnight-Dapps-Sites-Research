package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

/**
 * CLAUDE-AP-38: pin the completion-notification icon decision that
 * used to live inline in ProveService.notifyFinished — a DONE job
 * carries the upload-done icon and every other state carries the
 * error icon. These tests keep the extraction behaviour-identical.
 */
class Ap38FinishedNotificationIconTest {

    @Test fun doneGetsTheUploadDoneIcon() {
        assertEquals(android.R.drawable.stat_sys_upload_done, finishedNotificationIcon(JobState.DONE))
    }

    @Test fun failedGetsTheErrorIcon() {
        assertEquals(android.R.drawable.stat_notify_error, finishedNotificationIcon(JobState.FAILED))
    }

    @Test fun interruptedGetsTheErrorIcon() {
        // INTERRUPTED speaks with its reconstructed failure (CLAUDE-AP-22),
        // so it carries the error icon, not the done icon.
        assertEquals(android.R.drawable.stat_notify_error, finishedNotificationIcon(JobState.INTERRUPTED))
    }

    @Test fun cancelledFallsIntoTheErrorBranchButNeverPosts() {
        // Pinned deliberately: the decision is a plain DONE-or-error
        // split, so CANCELLED maps to the error icon — but it is
        // unreachable in practice, because finishedNotificationText
        // returns null for CANCELLED and notifyFinished returns early.
        assertEquals(android.R.drawable.stat_notify_error, finishedNotificationIcon(JobState.CANCELLED))
    }

    @Test fun nonTerminalStatesFallIntoTheErrorBranch() {
        // Also unreachable in practice (notifyFinished only runs once
        // the job is no longer running), pinned so the split stays total.
        assertEquals(android.R.drawable.stat_notify_error, finishedNotificationIcon(JobState.IDLE))
        assertEquals(android.R.drawable.stat_notify_error, finishedNotificationIcon(JobState.PROVING))
    }

    @Test fun theTwoIconsAreDistinct() {
        assertNotEquals(
            finishedNotificationIcon(JobState.DONE),
            finishedNotificationIcon(JobState.FAILED)
        )
    }
}
