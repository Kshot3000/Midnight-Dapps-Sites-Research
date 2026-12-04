package tech.kshot.midnightprover

import androidx.compose.ui.graphics.Color
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-20: pin the previously untested edges of [Copy]'s pure
 * formatting helpers, the [Contrast] WCAG math, and [HexCloak]'s
 * short-hex preview.
 *
 * Grok17LogicTest pins the happy paths (a well-formed `["V2", "V3"]`
 * version list, each failure kind having a distinct message). What was
 * not pinned: how formatProofVersions degrades on the malformed lists a
 * non-stock or older server could actually send, that the Http and
 * unknown failure kinds pass the stored message through verbatim (they
 * are the only kinds whose text comes from the server / the throwable,
 * so a formatting change there would rewrite what the user is told),
 * serverDetails' optional capacity segment, and the contrast function's
 * mathematical anchors (1:1 for identical colours, 21:1 for black on
 * white) that the palette AA assertions are built on.
 */
class Ap20FormatProofVersionsTest {
    @Test fun emptyAndBracketOnlyInputsFallBackToQuestionMark() {
        assertEquals("?", Copy.formatProofVersions(""))
        assertEquals("?", Copy.formatProofVersions("[]"))
        assertEquals("?", Copy.formatProofVersions("[ ]"))
        assertEquals("?", Copy.formatProofVersions("   "))
    }

    @Test fun singleVersionWithOrWithoutBracketsAndQuotes() {
        assertEquals("V2", Copy.formatProofVersions("[\"V2\"]"))
        assertEquals("V2", Copy.formatProofVersions("V2"))
        assertEquals("V2", Copy.formatProofVersions("\"V2\""))
    }

    @Test fun unquotedListParsesLikeTheQuotedForm() {
        assertEquals("V2, V3", Copy.formatProofVersions("[V2, V3]"))
    }

    @Test fun emptyEntriesFromStrayCommasAreDropped() {
        assertEquals("V2", Copy.formatProofVersions("[\"V2\",]"))
        assertEquals("V2, V3", Copy.formatProofVersions("V2,,V3"))
        assertEquals("V2, V3", Copy.formatProofVersions("[\"V2\", \"\", \"V3\"]"))
    }

    @Test fun whitespaceAroundEntriesIsTrimmed() {
        assertEquals("V2, V3", Copy.formatProofVersions("[ \"V2\" , \"V3\" ]"))
    }
}

class Ap20CopyHelpersTest {
    @Test fun serverDetailsWithoutCapacityOmitsTheJobsSegment() {
        assertEquals(
            "Version 9.0.2 · Proof formats V2, V3 · Ready: yes",
            Copy.serverDetails("9.0.2", "V2, V3", ready = true, n = null)
        )
        assertEquals(
            "Version 9.0.2 · Proof formats V2, V3 · Ready: no",
            Copy.serverDetails("9.0.2", "V2, V3", ready = false, n = null)
        )
    }

    @Test fun serverDetailsWithCapacityAppendsItEvenWhenZero() {
        // n is Int?: a reported capacity of 0 is real information from
        // /ready, not a missing value, so it must still be shown.
        assertEquals(
            "Version 9.0.2 · Proof formats V2, V3 · Ready: yes · Up to 4 jobs at once",
            Copy.serverDetails("9.0.2", "V2, V3", ready = true, n = 4)
        )
        assertEquals(
            "Version 9.0.2 · Proof formats V2, V3 · Ready: yes · Up to 0 jobs at once",
            Copy.serverDetails("9.0.2", "V2, V3", ready = true, n = 0)
        )
    }

    @Test fun interpolatedHelpersCarryTheirArgumentVerbatim() {
        assertEquals("Up to 0 jobs", Copy.chipJobs(0))
        assertEquals("Up to 1 jobs", Copy.chipJobs(1))
        assertEquals("Proofs V2", Copy.chipProofs("V2"))
        assertEquals(
            "Can't reach the proof server at http://127.0.0.1:6300. Check that it's running and the address is right.",
            Copy.statusUnreachable("http://127.0.0.1:6300")
        )
        assertEquals(
            "This server reports version 8.1.0. The app was tested with 9.0.2, so results may differ.",
            Copy.statusVersionMismatch("8.1.0")
        )
        assertEquals("Proof returned in 2 s", Copy.doneTitle("2 s"))
        assertEquals("Proving on 127.0.0.1:6300", Copy.notificationTitle("127.0.0.1:6300"))
        assertEquals("3 s so far", Copy.notificationBody("3 s"))
    }

    @Test fun footerJoinsIndependenceAndHandle() {
        assertEquals("${Attribution.INDEPENDENCE} · @kshot9000", Copy.FOOTER_INDEPENDENCE)
        assertEquals("@kshot9000", Attribution.HANDLE)
    }
}

class Ap20FailureMessageTest {
    @Test fun httpKindPassesTheStoredMessageThroughVerbatim() {
        // FailureInfo for an Http failure already holds the formatted
        // errHttp text; failureMessage must not re-wrap or replace it.
        val stored = Copy.errHttp(500, "boom")
        assertEquals(stored, Copy.failureMessage(FailureInfo("Http", "t", stored), 15))
    }

    @Test fun unknownKindFallsBackToTheStoredMessage() {
        assertEquals(
            "something unexpected",
            Copy.failureMessage(FailureInfo("SomethingElse", "t", "something unexpected"), 15)
        )
    }

    @Test fun timeoutMessageUsesTheSuppliedMinutesNotTheStoredText() {
        val f = FailureInfo("Timeout", "t", "stored text that must be ignored")
        assertEquals(Copy.errTimeout(3), Copy.failureMessage(f, 3))
        assertTrue(Copy.failureMessage(f, 3).contains("after 3 minutes"))
        assertTrue(Copy.failureMessage(f, 1).contains("after 1 minutes"))
    }

    @Test fun fixedKindsIgnoreTheStoredMessage() {
        assertEquals(Copy.ERR_UNREACHABLE, Copy.failureMessage(FailureInfo("Unreachable", "t", "ignored"), 15))
        assertEquals(Copy.ERR_QUEUE_FULL, Copy.failureMessage(FailureInfo("QueueFull", "t", "ignored"), 15))
        assertEquals(Copy.ERR_BUSY, Copy.failureMessage(FailureInfo("Busy", "t", "ignored"), 15))
        assertEquals(Copy.ERR_CANCELLED, Copy.failureMessage(FailureInfo("Cancelled", "t", "ignored"), 15))
        assertEquals(Copy.ERR_INTERRUPTED, Copy.failureMessage(FailureInfo("Interrupted", "t", "ignored"), 15))
    }
}

class Ap20ContrastMathTest {
    @Test fun identicalColoursHaveRatioOne() {
        assertEquals(1.0, Contrast.ratio(Color.White, Color.White), 0.001)
        assertEquals(1.0, Contrast.ratio(MidnightPalette.Nebula, MidnightPalette.Nebula), 0.001)
    }

    @Test fun blackOnWhiteIsTheMaximumRatio21() {
        assertEquals(21.0, Contrast.ratio(Color.Black, Color.White), 0.01)
    }

    @Test fun ratioIsSymmetric() {
        val a = MidnightPalette.Starlight
        val b = MidnightPalette.Nebula
        assertEquals(Contrast.ratio(a, b), Contrast.ratio(b, a), 0.0001)
    }

    @Test fun luminanceAnchorsAreZeroAndOne() {
        assertEquals(0.0, Contrast.luminance(Color.Black), 0.001)
        assertEquals(1.0, Contrast.luminance(Color.White), 0.001)
    }

    @Test fun grayscalePaletteIsStrictlyOrderedByLightness() {
        // The monochrome design carries state by lightness alone, so the
        // ramp's luminance order is a design invariant, not a detail.
        assertTrue(Contrast.luminance(MidnightPalette.Starlight) > Contrast.luminance(MidnightPalette.Moonlight))
        assertTrue(Contrast.luminance(MidnightPalette.Moonlight) > Contrast.luminance(MidnightPalette.DimStar))
        assertTrue(Contrast.luminance(MidnightPalette.DimStar) > Contrast.luminance(MidnightPalette.Nebula))
        assertTrue(Contrast.luminance(MidnightPalette.NebulaHigh) > Contrast.luminance(MidnightPalette.Nebula))
    }
}

class Ap20HexCloakShortHexTest {
    @Test fun shortHexPreviewRepeatsTheWholeHexOnBothSidesOfTheEllipsis() {
        // take(48) / takeLast(8) overlap below 56 chars: the preview of a
        // short proof is the whole hex twice. Pin it so a future
        // "smarter" truncation changes this deliberately, not silently.
        assertEquals("0xabcd…abcd", HexCloak.preview("abcd", cloaked = false))
        assertEquals("0xab…ab", HexCloak.preview("ab", cloaked = false))
    }

    @Test fun exactly56CharHexPreviewHasNoOverlap() {
        val hex = "0123456789abcdef".repeat(3) + "01234567" // 56 chars
        assertEquals(56, hex.length)
        assertEquals("0x" + hex.take(48) + "…" + hex.takeLast(8), HexCloak.preview(hex, cloaked = false))
        assertEquals("0x0123456789abcdef0123456789abcdef0123456789abcdef…01234567", HexCloak.preview(hex, cloaked = false))
    }

    @Test fun cloakedShortHexIsStillFullyMasked() {
        assertEquals("0x" + HexCloak.MASK, HexCloak.preview("abcd", cloaked = true))
        assertEquals(HexCloak.MASK, HexCloak.label("abcd", cloaked = true))
    }
}
