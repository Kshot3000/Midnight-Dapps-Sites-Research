package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-42: pin [flowStep], the mapping from UI state to the
 * Prove screen's four-step indicator (Load / Review / Prove / Result).
 * FlowSteps indexes its step list with this value and builds its
 * accessibility description from it ("Step ${current + 1} of 4"), so
 * the result must stay inside 0..3 for every session state, and the
 * session state must win over the draft: a payload left in the editor
 * must not pull a running or finished job back to Review.
 *
 * The draft branch goes through the state's derived draftInfo, which
 * is non-null only for a draft that passes payload validation —
 * an invalid draft is still Load, not Review.
 */
class Ap42FlowStepTest {

    private fun state(jobState: JobState, draft: String = ""): ProverUiState =
        ProverUiState(
            draft = draft,
            session = ProveSession(state = jobState)
        )

    @Test fun provingIsTheProveStep() {
        assertEquals(2, flowStep(state(JobState.PROVING)))
    }

    @Test fun provingWinsOverAValidDraft() {
        assertEquals(2, flowStep(state(JobState.PROVING, draft = "00ff")))
    }

    @Test fun doneIsTheResultStep() {
        assertEquals(3, flowStep(state(JobState.DONE)))
    }

    @Test fun doneWinsOverAValidDraft() {
        assertEquals(3, flowStep(state(JobState.DONE, draft = "00ff")))
    }

    @Test fun idleWithNoDraftIsTheLoadStep() {
        assertEquals(0, flowStep(state(JobState.IDLE)))
    }

    @Test fun idleWithAValidDraftIsTheReviewStep() {
        assertEquals(1, flowStep(state(JobState.IDLE, draft = "00ff")))
    }

    @Test fun idleWithAnInvalidDraftStaysOnLoad() {
        // draftInfo is null for a draft that fails validation, so an
        // invalid payload must not advance the indicator to Review.
        assertEquals(0, flowStep(state(JobState.IDLE, draft = "zz")))
        assertEquals(0, flowStep(state(JobState.IDLE, draft = "0")))
    }

    @Test fun nonTerminalStatesFallBackToTheDraft() {
        // FAILED, CANCELLED and INTERRUPTED have no step of their
        // own: with no valid draft they show Load, with one, Review.
        for (jobState in listOf(JobState.FAILED, JobState.CANCELLED, JobState.INTERRUPTED)) {
            assertEquals("$jobState with no draft", 0, flowStep(state(jobState)))
            assertEquals("$jobState with a valid draft", 1, flowStep(state(jobState, draft = "00ff")))
        }
    }

    @Test fun everyCombinationStaysInsideTheStepList() {
        // FlowSteps does steps[current] for its content description;
        // an out-of-range value would crash the Prove screen.
        for (jobState in JobState.entries) {
            for (draft in listOf("", "zz", "00ff")) {
                val step = flowStep(state(jobState, draft = draft))
                assertTrue("$jobState / draft='$draft' gave $step", step in 0..3)
            }
        }
    }
}
