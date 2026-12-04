package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * CLAUDE-AP-24: pin the imported-payload decision that used to live
 * inline in ProverViewModel.importPayload — hex text is kept as hex
 * (cleaned), anything else is treated as a raw payload and hex-encoded
 * byte for byte, and the user message follows what can be read from the
 * resulting payload (unusable / header-ok with its size / no header).
 * The extraction is behaviour-identical; these tests keep it that way.
 */
class Ap24ImportPayloadTest {

    @Test fun hexTextOfRealPayloadIsKeptAndNamedWithItsSize() {
        val (hex, message) = importedPayload(Fixtures.dustSpendHex.toByteArray(Charsets.US_ASCII), "a shared text")
        assertEquals(Fixtures.dustSpendHex, hex)
        assertEquals("Imported 1.5 KB from a shared text.", message)
    }

    @Test fun messyHexTextIsCleanedToTheSameDraft() {
        val messy = " 0X" + Fixtures.dustSpendHex.uppercase() + "\n"
        val (hex, message) = importedPayload(messy.toByteArray(Charsets.US_ASCII), "the clipboard")
        assertEquals(Fixtures.dustSpendHex, hex)
        assertEquals("Imported 1.5 KB from the clipboard.", message)
    }

    @Test fun rawPayloadBytesAreHexEncodedByteForByte() {
        val (hex, message) = importedPayload(Fixtures.dustSpend, "an opened file")
        assertEquals(Fixtures.dustSpendHex, hex)
        assertEquals("Imported 1.5 KB from an opened file.", message)
    }

    @Test fun validHexWithoutTheHeaderImportsWithAWarning() {
        val (hex, message) = importedPayload("deadbeef".toByteArray(Charsets.US_ASCII), "a shared file")
        assertEquals("deadbeef", hex)
        assertEquals(
            "Imported from a shared file — it doesn't start with a Midnight proving-payload header, so the server may reject it.",
            message
        )
    }

    @Test fun emptyImportIsNotAUsablePayload() {
        val (hex, message) = importedPayload(ByteArray(0), "a shared file")
        assertEquals("", hex)
        assertEquals("Imported from a shared file, but it isn't a usable payload.", message)
    }

    @Test fun nonHexTextIsTreatedAsRawBytesNotDiscarded() {
        val (hex, message) = importedPayload("hello!".toByteArray(Charsets.US_ASCII), "a shared text")
        assertEquals("68656c6c6f21", hex)
        assertEquals(
            "Imported from a shared text — it doesn't start with a Midnight proving-payload header, so the server may reject it.",
            message
        )
    }

    @Test fun oddLengthHexTextFallsBackToTheRawBytePath() {
        // "abc" fails validation as ODD, so its ASCII bytes — not the
        // text as hex — become the draft. Pinned deliberately: changing
        // this changes what an odd-length paste imports as.
        val (hex, message) = importedPayload("abc".toByteArray(Charsets.US_ASCII), "the clipboard")
        assertEquals("616263", hex)
        assertEquals(
            "Imported from the clipboard — it doesn't start with a Midnight proving-payload header, so the server may reject it.",
            message
        )
    }

    @Test fun barePrefixIsTreatedAsRawBytes() {
        // A bare "0x" cleans to empty (INPUT_EMPTY), so it too takes the
        // raw-byte path instead of importing as an empty payload.
        val (hex, _) = importedPayload("0x".toByteArray(Charsets.US_ASCII), "the clipboard")
        assertEquals("3078", hex)
    }
}
