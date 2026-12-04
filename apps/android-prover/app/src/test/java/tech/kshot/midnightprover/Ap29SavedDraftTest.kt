package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * CLAUDE-AP-29: pin the saved-draft decision that used to live inline
 * in ProverViewModel.onDraftChange — a draft at or under the bundle
 * size limit is stored in the SavedStateHandle verbatim so process
 * death restores exactly what the editor held; one char over the
 * limit stores nothing (null removes the key) and the payload then
 * survives only in memory and the engine's files. The extraction is
 * behaviour-identical; these tests keep it that way.
 */
class Ap29SavedDraftTest {

    @Test fun theSavedDraftCapIs200kChars() {
        // Pin the literal cap, not just behaviour relative to it: the
        // constant is the bundle-safety boundary this decision exists for.
        assertEquals(200_000, ProverViewModel.MAX_SAVED_DRAFT)
    }

    @Test fun emptyDraftIsSavedAsAnEmptyStringNotDropped() {
        // Clearing the editor is a state recovery must honour: ""
        // is stored, null (key removed) would resurrect nothing —
        // and the ViewModel's restore treats both alike only because
        // its fallback is also "". Pin the stored form itself.
        assertEquals("", savedDraft(""))
    }

    @Test fun shortDraftIsSavedVerbatim() {
        assertEquals("6d69646e69676874", savedDraft("6d69646e69676874"))
    }

    @Test fun draftIsNotCleanedBeforeSaving() {
        // No cleanHex / trim: stray whitespace and upper case the user
        // typed are what recovery restores; cleaning happens at prove.
        assertEquals("  0XAB cd\n", savedDraft("  0XAB cd\n"))
    }

    @Test fun draftExactlyAtTheCapIsSaved() {
        val atCap = "a".repeat(ProverViewModel.MAX_SAVED_DRAFT)
        assertEquals(atCap, savedDraft(atCap))
    }

    @Test fun draftOneCharOverTheCapIsDropped() {
        assertNull(savedDraft("a".repeat(ProverViewModel.MAX_SAVED_DRAFT + 1)))
    }

    @Test fun veryLargeDraftIsDropped() {
        assertNull(savedDraft("ab".repeat(ProverViewModel.MAX_SAVED_DRAFT)))
    }
}
