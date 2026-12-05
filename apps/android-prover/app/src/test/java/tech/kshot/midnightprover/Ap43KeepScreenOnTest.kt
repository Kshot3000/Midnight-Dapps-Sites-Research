package tech.kshot.midnightprover

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-43: pin [keepScreenOnWhileProving], the decision behind
 * ProverApp's DisposableEffect that holds the screen on during a
 * proof. Both conditions are required: the keep-screen-on setting
 * alone must not pin the screen on while the app sits idle (battery),
 * and a running proof alone must not override a user who turned the
 * setting off.
 */
class Ap43KeepScreenOnTest {

    @Test fun runningWithSettingOnKeepsTheScreenOn() {
        assertTrue(keepScreenOnWhileProving(isRunning = true, keepScreenOnSetting = true))
    }

    @Test fun runningWithSettingOffLetsTheScreenSleep() {
        assertFalse(keepScreenOnWhileProving(isRunning = true, keepScreenOnSetting = false))
    }

    @Test fun idleWithSettingOnLetsTheScreenSleep() {
        assertFalse(keepScreenOnWhileProving(isRunning = false, keepScreenOnSetting = true))
    }

    @Test fun idleWithSettingOffLetsTheScreenSleep() {
        assertFalse(keepScreenOnWhileProving(isRunning = false, keepScreenOnSetting = false))
    }
}
