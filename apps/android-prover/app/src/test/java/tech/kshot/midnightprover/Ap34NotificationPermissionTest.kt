package tech.kshot.midnightprover

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-34: pin the completion-notification permission gate that
 * used to live inline in ProveService.notifyFinished — POST_NOTIFICATIONS
 * is a runtime permission only from API 33, so below 33 the finished
 * notification always posts, and on 33+ it posts only when granted.
 * These tests keep the extraction behaviour-identical.
 */
class Ap34NotificationPermissionTest {

    @Test fun belowApi33AlwaysPostsEvenWithoutTheGrant() {
        // The permission did not exist as a runtime permission before
        // Android 13, so the check's result must not gate anything.
        assertTrue(canPostCompletionNotification(32, permissionGranted = false))
        assertTrue(canPostCompletionNotification(28, permissionGranted = false))
        assertTrue(canPostCompletionNotification(21, permissionGranted = false))
    }

    @Test fun belowApi33AlsoPostsWithTheGrant() {
        assertTrue(canPostCompletionNotification(32, permissionGranted = true))
    }

    @Test fun api33PostsOnlyWhenGranted() {
        // API 33 (Android 13) is the exact boundary where the runtime
        // permission arrived.
        assertTrue(canPostCompletionNotification(33, permissionGranted = true))
        assertFalse(canPostCompletionNotification(33, permissionGranted = false))
    }

    @Test fun aboveApi33PostsOnlyWhenGranted() {
        assertTrue(canPostCompletionNotification(34, permissionGranted = true))
        assertTrue(canPostCompletionNotification(35, permissionGranted = true))
        assertFalse(canPostCompletionNotification(34, permissionGranted = false))
        assertFalse(canPostCompletionNotification(35, permissionGranted = false))
    }

    @Test fun aDeniedPermissionNeverPostsOnAnyModernApi() {
        for (sdk in 33..40) {
            assertFalse("sdk $sdk", canPostCompletionNotification(sdk, permissionGranted = false))
        }
    }
}
