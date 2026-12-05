package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * CLAUDE-AP-53: pin the Activity history row's display decisions,
 * extracted from the `HistoryRow` composable as the pure
 * [historyRowTone], [historyRowGlyph] and [historyRowTitle]:
 *  - Tone and glyph use the same precedence as
 *    [JobRecord.outcome] (AP-16): success beats every flag,
 *    cancelled beats interrupted. A proven row is INFO/CHECK,
 *    a cancelled row NEUTRAL/CLOSE, an interrupted row
 *    WARN/WARNING, and a plain failure ERROR/WARNING — the
 *    interrupted and failed rows share the warning glyph and
 *    are told apart by tone and outcome label alone.
 *  - The tone table iterates every combination of the three
 *    record flags, so a precedence change fails here until it
 *    is decided deliberately.
 *  - Title: the circuit name wins whenever the record carries
 *    one (cloaked or not); an empty circuit falls back to the
 *    transaction preview through the privacy cloak, so a
 *    cloaked row shows the mask and never the preview.
 */
class Ap53HistoryRowTest {

    private fun record(
        success: Boolean = false,
        cancelled: Boolean = false,
        interrupted: Boolean = false,
        circuit: String = "",
        txPreview: String = "0xpreview"
    ) = JobRecord(
        finishedAtMillis = 0, serverUrl = "u", txPreview = txPreview,
        success = success, durationSeconds = 1.0, detail = "",
        circuit = circuit, cancelled = cancelled, interrupted = interrupted
    )

    @Test fun toneFollowsOutcomePrecedenceForEveryFlagCombination() {
        for (success in listOf(false, true)) {
            for (cancelled in listOf(false, true)) {
                for (interrupted in listOf(false, true)) {
                    val r = record(success, cancelled, interrupted)
                    val expected = when {
                        success -> Tone.INFO
                        cancelled -> Tone.NEUTRAL
                        interrupted -> Tone.WARN
                        else -> Tone.ERROR
                    }
                    assertEquals("tone for $r", expected, historyRowTone(r))
                }
            }
        }
        assertEquals(Tone.INFO, historyRowTone(record(success = true)))
        assertEquals(Tone.NEUTRAL, historyRowTone(record(cancelled = true)))
        assertEquals(Tone.WARN, historyRowTone(record(interrupted = true)))
        assertEquals(Tone.ERROR, historyRowTone(record()))
    }

    @Test fun glyphFollowsTheSamePrecedence() {
        for (success in listOf(false, true)) {
            for (cancelled in listOf(false, true)) {
                for (interrupted in listOf(false, true)) {
                    val r = record(success, cancelled, interrupted)
                    val expected = when {
                        success -> HistoryGlyph.CHECK
                        cancelled -> HistoryGlyph.CLOSE
                        else -> HistoryGlyph.WARNING
                    }
                    assertEquals("glyph for $r", expected, historyRowGlyph(r))
                }
            }
        }
        // Interrupted and failed share the warning glyph.
        assertEquals(HistoryGlyph.WARNING, historyRowGlyph(record(interrupted = true)))
        assertEquals(HistoryGlyph.WARNING, historyRowGlyph(record()))
    }

    @Test fun toneCarriesTheRowsPreviousColours() {
        assertEquals(MidnightPalette.ProofGlow, historyRowTone(record(success = true)).color)
        assertEquals(MidnightPalette.Moonlight, historyRowTone(record(cancelled = true)).color)
        assertEquals(MidnightPalette.WarningAmber, historyRowTone(record(interrupted = true)).color)
        assertEquals(MidnightPalette.ErrorRose, historyRowTone(record()).color)
    }

    @Test fun circuitNameWinsOverThePreview() {
        val r = record(circuit = "midnight/dust/spend", txPreview = "0xpreview")
        assertEquals("midnight/dust/spend", historyRowTitle(r, cloaked = false))
        assertEquals("midnight/dust/spend", historyRowTitle(r, cloaked = true))
    }

    @Test fun emptyCircuitFallsBackToTheCloakedPreview() {
        val r = record(circuit = "", txPreview = "0xpreview")
        assertEquals("0xpreview", historyRowTitle(r, cloaked = false))
        assertEquals(HexCloak.MASK, historyRowTitle(r, cloaked = true))
        // An empty preview stays empty even cloaked (HexCloak.label's rule).
        assertEquals("", historyRowTitle(record(txPreview = ""), cloaked = true))
    }
}
