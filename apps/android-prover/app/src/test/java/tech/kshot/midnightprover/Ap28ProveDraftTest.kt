package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * CLAUDE-AP-28: pin the prove-time draft resolution that used to live
 * inline in ProverViewModel.prove — a blank draft falls back to the
 * last job's payload (the retry path), any non-blank draft is proved
 * exactly as typed, and with no last payload a blank draft stays
 * blank for the engine to refuse. The extraction is
 * behaviour-identical; these tests keep it that way.
 */
class Ap28ProveDraftTest {

    private val lastPayload = "6d69646e69676874"
    private val typedDraft = "00ff"

    @Test fun emptyDraftRestoresTheLastPayload() {
        assertEquals(lastPayload, proveDraft("", lastPayload))
    }

    @Test fun whitespaceOnlyDraftRestoresTheLastPayload() {
        // isBlank, not isEmpty: stray whitespace from an import or the
        // editor must not turn a retry into an empty-payload refusal.
        assertEquals(lastPayload, proveDraft("  \n\t ", lastPayload))
    }

    @Test fun nonBlankDraftIsProvedExactlyAsTyped() {
        assertEquals(typedDraft, proveDraft(typedDraft, lastPayload))
    }

    @Test fun nonBlankDraftIsKeptWhenThereIsNoLastPayload() {
        assertEquals(typedDraft, proveDraft(typedDraft, ""))
    }

    @Test fun blankDraftStaysBlankWhenThereIsNoLastPayload() {
        assertEquals("", proveDraft("", ""))
    }

    @Test fun whitespaceDraftStaysAsTypedWhenThereIsNoLastPayload() {
        // No fallback exists, so the draft is returned verbatim — the
        // engine, not this decision, owns the empty-payload refusal.
        assertEquals("   ", proveDraft("   ", ""))
    }

    @Test fun whitespaceOnlyLastPayloadIsRestoredVerbatim() {
        // The pre-extraction guard was isNotEmpty, not isNotBlank: a
        // merely non-empty stored payload counts. (The engine only
        // ever stores validated hex, so this pins the literal guard.)
        assertEquals(" ", proveDraft("", " "))
    }

    @Test fun draftEqualToTheLastPayloadIsKept() {
        assertEquals(lastPayload, proveDraft(lastPayload, lastPayload))
    }
}
