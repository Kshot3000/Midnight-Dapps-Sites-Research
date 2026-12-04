package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-17: pin the remaining server-URL guard edges, hex-input
 * normalisation, and display-format boundaries.
 *
 * The URL cases are the security-relevant ones: `baseUrlError` /
 * `isLocalhost` decide whether plain http may leave the phone, so
 * lookalike hosts (a loopback-looking prefix on a real domain, the
 * `127.1` shorthand, a trailing-dot localhost) must stay OFF-phone —
 * only the exact LOOPBACK_HOSTS set counts as this phone. Tests only;
 * no app code changes.
 */
class Ap17UrlHexEdgeTest {

    // --- baseUrlError: port boundaries -------------------------------------

    @Test fun portZeroIsRefusedWithThePortMessage() {
        assertEquals(
            "The port must be between 1 and 65535.",
            ProofJobInput.baseUrlError("http://127.0.0.1:0")
        )
    }

    @Test fun portAboveRangeIsRefusedWithThePortMessage() {
        assertEquals(
            "The port must be between 1 and 65535.",
            ProofJobInput.baseUrlError("http://127.0.0.1:65536")
        )
    }

    @Test fun portRangeEndsAreAccepted() {
        assertNull(ProofJobInput.baseUrlError("http://127.0.0.1:1"))
        assertNull(ProofJobInput.baseUrlError("http://127.0.0.1:65535"))
    }

    // --- baseUrlError: one exact message per refusal branch -----------------

    @Test fun blankAddressGetsTheEnterAddressMessage() {
        assertEquals(
            "Enter the proof server address, e.g. http://127.0.0.1:6300",
            ProofJobInput.baseUrlError("   ")
        )
    }

    @Test fun addressWithSpacesGetsTheSpacesMessage() {
        assertEquals(
            "The address can't contain spaces.",
            ProofJobInput.baseUrlError("http://127.0.0.1: 6300")
        )
    }

    @Test fun nonHttpSchemeGetsTheSchemeMessage() {
        assertEquals(
            "Use http:// or https://.",
            ProofJobInput.baseUrlError("ftp://127.0.0.1:6300")
        )
    }

    @Test fun schemeOnlyAddressGetsTheWebAddressMessage() {
        // URI("http://") itself fails to parse, so this lands on the
        // generic web-address refusal, not the missing-host branch.
        assertEquals(
            "That doesn't look like a web address.",
            ProofJobInput.baseUrlError("http://")
        )
    }

    // --- lookalike loopback hosts stay off-phone ----------------------------

    @Test fun loopbackPrefixOnARegisteredDomainIsOffPhone() {
        assertFalse(ProofJobInput.isLocalhost("http://127.0.0.1.evil.com:6300"))
        assertFalse(ProofJobInput.isLocalhost("http://localhost.evil.com:6300"))
        assertEquals(
            Copy.URL_OFF_PHONE_DISABLED,
            ProofJobInput.baseUrlError("http://127.0.0.1.evil.com:6300")
        )
        assertEquals(
            Copy.URL_OFF_PHONE_DISABLED,
            ProofJobInput.baseUrlError("http://localhost.evil.com:6300")
        )
    }

    @Test fun shorthandAndTrailingDotLoopbackFormsAreOffPhone() {
        // `127.1` and `localhost.` can resolve to loopback at the OS level,
        // but they are not in LOOPBACK_HOSTS, so the app must treat them as
        // off-phone (https + opt-in) — the safe direction.
        assertFalse(ProofJobInput.isLocalhost("http://127.1:6300"))
        assertFalse(ProofJobInput.isLocalhost("http://localhost.:6300"))
        // java.net.URI yields no host for the `127.1` shorthand form, so it
        // is refused outright with the missing-host message — it never
        // reaches the off-phone branch and is never treated as loopback.
        assertEquals(
            "The address needs a host, e.g. 127.0.0.1.",
            ProofJobInput.baseUrlError("http://127.1:6300")
        )
        assertEquals(
            Copy.URL_OFF_PHONE_DISABLED,
            ProofJobInput.baseUrlError("http://localhost.:6300")
        )
    }

    @Test fun localhostMatchingIsCaseInsensitiveAndSchemeOptional() {
        assertTrue(ProofJobInput.isLocalhost("http://LOCALHOST:6300"))
        assertTrue(ProofJobInput.isLocalhost("127.0.0.1:6300"))
        assertFalse(ProofJobInput.isLocalhost(""))
    }

    // --- normaliseBaseUrl: what it silently drops (baseUrlError guards it) --

    @Test fun normaliseDropsUserInfoAndRepeatedTrailingSlashes() {
        assertEquals(
            "http://127.0.0.1:6300",
            ProofJobInput.normaliseBaseUrl("http://user:pw@127.0.0.1:6300///")
        )
    }

    // --- cleanHex / validationError: 0x prefix and error precedence ---------

    @Test fun cleanHexStripsZeroXPrefixEitherCase() {
        assertEquals("00ff", ProofJobInput.cleanHex("0x00FF"))
        assertEquals("ab", ProofJobInput.cleanHex("0XaB"))
        assertEquals("", ProofJobInput.cleanHex("0x"))
    }

    @Test fun bareZeroXPrefixValidatesAsEmpty() {
        assertEquals(Copy.INPUT_EMPTY, ProofJobInput.validationError("0x"))
        assertEquals(Copy.INPUT_ODD, ProofJobInput.validationError("0x0"))
    }

    @Test fun notHexBeatsOddLength() {
        // The hex check runs before the length check, so a short non-hex
        // string reports NOT_HEX, never ODD.
        assertEquals(Copy.INPUT_NOT_HEX, ProofJobInput.validationError("z"))
        assertEquals(Copy.INPUT_NOT_HEX, ProofJobInput.validationError("0xg0"))
    }

    // --- HexCodec: empty and upper-case inputs ------------------------------

    @Test fun hexCodecHandlesEmptyAndUpperCase() {
        assertEquals(0, HexCodec.hexToBytes("").size)
        assertEquals("", HexCodec.bytesToHex(ByteArray(0)))
        assertTrue(
            HexCodec.hexToBytes("FF00").contentEquals(byteArrayOf(0xff.toByte(), 0x00))
        )
    }

    // --- ProofFormat: header must be a strict prefix with a body ------------

    @Test fun proofHeaderAloneIsNotAProof() {
        val header = ProofFormat.PROOF_HEADER_TEXT.toByteArray(Charsets.US_ASCII)
        assertFalse(ProofFormat.isProof(header))
        assertFalse(ProofFormat.isProofHex(HexCodec.bytesToHex(header)))
        assertTrue(ProofFormat.isProofHex(HexCodec.bytesToHex(header) + "00"))
        assertFalse(ProofFormat.isProofHex("00" + HexCodec.bytesToHex(header)))
    }

    @Test fun summariseLabelsUnexpectedHeader() {
        assertEquals(
            "Server response · 7 bytes (unexpected header)",
            ProofFormat.summarise("garbage".toByteArray(Charsets.US_ASCII))
        )
    }

    // --- JobHistoryFormat: size / duration boundaries -----------------------

    @Test fun formatBytesBoundaries() {
        assertEquals("0 bytes", JobHistoryFormat.formatBytes(0))
        assertEquals("1023 bytes", JobHistoryFormat.formatBytes(1023))
        assertEquals("1.0 KB", JobHistoryFormat.formatBytes(1024))
        assertEquals("1.0 MB", JobHistoryFormat.formatBytes(1024 * 1024))
    }

    @Test fun formatDurationClampsNegativeAndRollsIntoMinutes() {
        assertEquals("0.0 s", JobHistoryFormat.formatDuration(-5.0))
        // 59.96 s rounds to 60.0 first, so it must read as a minute,
        // never "60.0 s" or "0 min 60 s" (the Joe P2-1 invariant).
        assertEquals("1 min 00 s", JobHistoryFormat.formatDuration(59.96))
        assertEquals("2 min 00 s", JobHistoryFormat.formatDuration(119.97))
    }

    @Test fun spokenDurationSingularAndZeroForms() {
        assertEquals("0 seconds", JobHistoryFormat.spokenDuration(0.0))
        assertEquals("1 minute 0 seconds", JobHistoryFormat.spokenDuration(60.0))
        assertEquals("1 minute 1 second", JobHistoryFormat.spokenDuration(61.0))
        assertEquals("2 minutes 5 seconds", JobHistoryFormat.spokenDuration(125.0))
    }

    @Test fun summariseTxAtTheTruncationBoundary() {
        // 12 hex chars render in full; 14 switch to the truncated form.
        assertEquals("0x001122334455 · 6 bytes", JobHistoryFormat.summariseTx("001122334455"))
        assertEquals("0x00112233…aabb · 8 bytes", JobHistoryFormat.summariseTx("001122334455aabb"))
    }
}
