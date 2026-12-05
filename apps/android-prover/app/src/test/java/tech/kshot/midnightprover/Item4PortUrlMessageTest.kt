package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * Item-4 port round (PR #633): pin the exact user-visible
 * wording of the mainnet numeric-loopback refusal.
 *
 * Hermes' session read the candidate code as showing a silent localhost
 * rejection — the field's error line supposedly only showing baseUrlError
 * (null for localhost), so tapping Save would give no feedback. That
 * reading was wrong at head 9b8f5f8: ProverUiState.urlError already returns
 * mainnetBaseUrlError in mainnet mode, OtherScreens renders it as the
 * field's supporting text, and Ap18 pins localhost -> error /
 * 127.0.0.1/[::1] -> null. No production change was needed; this test
 * pins the exact refusal message instead, so the wording Sol and Hermes
 * cite in evidence cannot drift silently.
 */
class Item4PortUrlMessageTest {
    companion object {
        const val REFUSAL = "Mainnet candidate requires a numeric loopback address."
    }

    /** localhost is refused with the exact numeric-loopback message. */
    @Test fun localhostRefusalMessage() {
        assertEquals(REFUSAL, ProofJobInput.mainnetBaseUrlError("http://localhost:6300"))
    }

    /**
     * A LAN address is refused before the mainnet check runs: baseUrlError
     * rejects non-localhost hosts first, so the visible message is the
     * off-phone-disabled text, not the numeric-loopback refusal. Still a
     * visible refusal — just a different (earlier) one.
     */
    @Test fun lanRefusalMessage() {
        assertEquals(
            Copy.URL_OFF_PHONE_DISABLED,
            ProofJobInput.mainnetBaseUrlError("http://192.168.1.20:6300")
        )
    }

    /** Numeric loopback is accepted. */
    @Test fun numericLoopbackAccepted() {
        assertNull(ProofJobInput.mainnetBaseUrlError("http://127.0.0.1:6300"))
        assertNull(ProofJobInput.mainnetBaseUrlError("http://[::1]:6300"))
    }

    /**
     * In the mainnet variant, the UiState error the URL field displays IS
     * that refusal message (not a generic validator message, not null).
     * Mirrors Ap18's variant-branch pattern: in the debug variant the
     * same draft is a valid localhost URL, so only the mainnet branch
     * asserts the message.
     */
    @Test fun uiStateDisplaysRefusalMessageInMainnet() {
        if (!BuildConfig.MAINNET_CANDIDATE) return
        assertEquals(
            REFUSAL,
            ProverUiState(urlDraft = "http://localhost:6300").urlError
        )
        assertNull(ProverUiState(urlDraft = "http://127.0.0.1:6300").urlError)
    }
}
