package tech.kshot.midnightprover

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-40: pin the proving ring's arc sweep. Before the PR #653
 * graphics polish the ring drew a near-full 300° arc when reduced
 * motion made it static and a 110° arc while it spun; #653 hardcoded
 * 110° for both, so the "static arc when reduced motion" documented
 * on ProvingRing looked like a spinner frozen mid-spin. These tests
 * keep the restored split from regressing again.
 */
class Ap40ProvingRingSweepTest {

    @Test fun reducedMotionGetsTheNearFullStaticArc() {
        assertEquals(300f, provingRingSweepDegrees(reduceMotion = true), 0f)
    }

    @Test fun animatedGetsTheTravellingArc() {
        assertEquals(110f, provingRingSweepDegrees(reduceMotion = false), 0f)
    }

    @Test fun staticArcIsWiderThanTheTravellingArc() {
        assertTrue(provingRingSweepDegrees(true) > provingRingSweepDegrees(false))
    }

    @Test fun neitherArcIsEmptyOrFullCircle() {
        // 0° would hide the ring's progress affordance entirely and
        // 360° would be indistinguishable from the hairline track.
        for (reduce in listOf(true, false)) {
            val sweep = provingRingSweepDegrees(reduce)
            assertTrue(sweep > 0f && sweep < 360f)
        }
    }
}
