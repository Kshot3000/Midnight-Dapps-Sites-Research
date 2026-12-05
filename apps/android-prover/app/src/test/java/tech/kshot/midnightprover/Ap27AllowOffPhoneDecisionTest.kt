package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * CLAUDE-AP-27: pin the off-phone opt-in decision that used to live
 * inline in ProverViewModel.setAllowOffPhone — while a proof is
 * running the toggle is ignored entirely, turning the opt-in on never
 * moves the server, and turning it off snaps an off-phone server back
 * to this phone while leaving an on-phone server untouched. The
 * extraction is behaviour-identical; these tests keep it that way.
 */
class Ap27AllowOffPhoneDecisionTest {

    private val offPhoneHttps = "https://example.com:6300"
    private val offPhoneHttp = "http://192.168.1.20:6300"

    @Test fun runningIgnoresTurningTheOptInOn() {
        assertEquals(
            AllowOffPhoneDecision.Ignored,
            allowOffPhoneDecision(on = true, currentBaseUrl = offPhoneHttps, isRunning = true)
        )
    }

    @Test fun runningIgnoresTurningTheOptInOffEvenOffPhone() {
        // The running check ran first in setAllowOffPhone: no settings
        // write and no snap-back may disturb a proof in flight.
        assertEquals(
            AllowOffPhoneDecision.Ignored,
            allowOffPhoneDecision(on = false, currentBaseUrl = offPhoneHttps, isRunning = true)
        )
    }

    @Test fun turningOnKeepsTheDefaultLoopbackServer() {
        assertEquals(
            AllowOffPhoneDecision.Keep,
            allowOffPhoneDecision(on = true, currentBaseUrl = ProofJobInput.DEFAULT_BASE_URL, isRunning = false)
        )
    }

    @Test fun turningOnKeepsAnOffPhoneServer() {
        assertEquals(
            AllowOffPhoneDecision.Keep,
            allowOffPhoneDecision(on = true, currentBaseUrl = offPhoneHttps, isRunning = false)
        )
    }

    @Test fun turningOffKeepsTheDefaultLoopbackServer() {
        assertEquals(
            AllowOffPhoneDecision.Keep,
            allowOffPhoneDecision(on = false, currentBaseUrl = ProofJobInput.DEFAULT_BASE_URL, isRunning = false)
        )
    }

    @Test fun turningOffKeepsLocalhostAndIpv6LoopbackServers() {
        assertEquals(
            AllowOffPhoneDecision.Keep,
            allowOffPhoneDecision(on = false, currentBaseUrl = "http://localhost:6300", isRunning = false)
        )
        assertEquals(
            AllowOffPhoneDecision.Keep,
            allowOffPhoneDecision(on = false, currentBaseUrl = "http://[::1]:6300", isRunning = false)
        )
    }

    @Test fun turningOffSnapsBackFromAnOffPhoneHttpsServer() {
        assertEquals(
            AllowOffPhoneDecision.SnapBack,
            allowOffPhoneDecision(on = false, currentBaseUrl = offPhoneHttps, isRunning = false)
        )
    }

    @Test fun turningOffSnapsBackFromAnOffPhoneHttpServer() {
        assertEquals(
            AllowOffPhoneDecision.SnapBack,
            allowOffPhoneDecision(on = false, currentBaseUrl = offPhoneHttp, isRunning = false)
        )
    }

    @Test fun turningOffSnapsBackFromALookalikeLoopbackHost() {
        // Only the exact LOOPBACK_HOSTS set counts as this phone
        // (pinned in CLAUDE-AP-17); a lookalike host is off-phone.
        assertEquals(
            AllowOffPhoneDecision.SnapBack,
            allowOffPhoneDecision(on = false, currentBaseUrl = "https://127.0.0.1.evil.com:6300", isRunning = false)
        )
    }
}
