package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * CLAUDE-AP-26: pin the save-URL decision that used to live inline in
 * ProverViewModel.saveUrl — an invalid draft is refused (and wins over
 * the running case, since the validity check ran first), a valid draft
 * is refused while a proof is running, and anything else commits the
 * draft's normalised form. The extraction is behaviour-identical;
 * these tests keep it that way.
 */
class Ap26SaveUrlDecisionTest {

    @Test fun blankDraftIsInvalid() {
        assertEquals(SaveUrlDecision.Invalid, saveUrlDecision("", allowOffPhone = false, isRunning = false))
        assertEquals(SaveUrlDecision.Invalid, saveUrlDecision("   ", allowOffPhone = false, isRunning = false))
    }

    @Test fun draftWithAPathIsInvalid() {
        assertEquals(
            SaveUrlDecision.Invalid,
            saveUrlDecision("http://127.0.0.1:6300/prove", allowOffPhone = false, isRunning = false)
        )
    }

    @Test fun offPhoneDraftIsInvalidWhileOffPhoneIsDisabled() {
        assertEquals(
            SaveUrlDecision.Invalid,
            saveUrlDecision("https://example.com:6300", allowOffPhone = false, isRunning = false)
        )
    }

    @Test fun offPhoneHttpDraftIsInvalidEvenWhenOffPhoneIsAllowed() {
        assertEquals(
            SaveUrlDecision.Invalid,
            saveUrlDecision("http://example.com:6300", allowOffPhone = true, isRunning = false)
        )
    }

    @Test fun invalidDraftWinsOverTheRunningCase() {
        // The validity check ran before the running check in saveUrl:
        // a running job must not mask a bad address the user typed.
        assertEquals(SaveUrlDecision.Invalid, saveUrlDecision("", allowOffPhone = false, isRunning = true))
    }

    @Test fun validDraftIsRefusedWhileAProofIsRunning() {
        assertEquals(
            SaveUrlDecision.Running,
            saveUrlDecision(ProofJobInput.DEFAULT_BASE_URL, allowOffPhone = false, isRunning = true)
        )
    }

    @Test fun defaultUrlCommitsUnchanged() {
        assertEquals(
            SaveUrlDecision.Commit("http://127.0.0.1:6300"),
            saveUrlDecision(ProofJobInput.DEFAULT_BASE_URL, allowOffPhone = false, isRunning = false)
        )
    }

    @Test fun schemelessDraftCommitsWithHttpAdded() {
        assertEquals(
            SaveUrlDecision.Commit("http://127.0.0.1:6300"),
            saveUrlDecision("127.0.0.1:6300", allowOffPhone = false, isRunning = false)
        )
    }

    @Test fun commitNormalisesCaseAndTrailingSlash() {
        assertEquals(
            SaveUrlDecision.Commit("http://localhost:6300"),
            saveUrlDecision("HTTP://LOCALHOST:6300/", allowOffPhone = false, isRunning = false)
        )
    }

    @Test fun offPhoneHttpsDraftCommitsWhenOffPhoneIsAllowed() {
        assertEquals(
            SaveUrlDecision.Commit("https://example.com:6300"),
            saveUrlDecision("https://example.com:6300", allowOffPhone = true, isRunning = false)
        )
    }
}
