package tech.kshot.midnightprover

import androidx.compose.ui.geometry.Offset
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI

/**
 * CLAUDE-AP-41: pin the geometry of [ellipticPoint], the SOL-AP-3
 * elliptic-curve math behind the launch background. StarfieldBackground
 * builds its curve Path from 96 samples of this function (starting at
 * moveTo(-1, 0)) and places the orbiting dot with it, so a regression
 * here — a NaN from the square root, a drifted endpoint, a lost mirror
 * symmetry — would silently garble or vanish the shipped background.
 * The function was private and untested; it is now internal, with its
 * arithmetic unchanged.
 */
class Ap41EllipticPointTest {

    private val fullTurn = 2f * PI.toFloat()

    @Test fun angleZeroIsThePathStartPoint() {
        // StarfieldBackground opens its curve Path with moveTo(-1f, 0f)
        // and then lines through ellipticPoint samples; the first
        // sample (angle 0) must be that same point or the path kinks.
        val p = ellipticPoint(0f)
        assertEquals(-1f, p.x, 0f)
        assertEquals(0f, p.y, 0f)
    }

    @Test fun halfTurnIsTheRightHandCrossing() {
        val p = ellipticPoint(PI.toFloat())
        assertEquals(1f, p.x, 1e-4f)
        assertEquals(0f, p.y, 1e-4f)
    }

    @Test fun quarterTurnsAreTheTopAndBottomOfTheCurve() {
        // At x = -1/2 the curve y² = x³ − x peaks near ±0.98 after the
        // function's 1.6 vertical scale; the sign follows sin(angle).
        val top = ellipticPoint((PI / 2).toFloat())
        assertEquals(0f, top.x, 1e-4f)
        assertTrue("top y was ${top.y}", top.y > 0.97f && top.y < 0.99f)
        val bottom = ellipticPoint((3 * PI / 2).toFloat())
        assertEquals(0f, bottom.x, 1e-4f)
        assertTrue("bottom y was ${bottom.y}", bottom.y < -0.97f && bottom.y > -0.99f)
    }

    @Test fun everyBackgroundSampleIsFiniteAndInsideTheUnitBox() {
        // The exact sampling StarfieldBackground uses for its Path:
        // 96 steps over a full turn. A NaN or out-of-range coordinate
        // here is what would break the drawn curve.
        for (step in 0..96) {
            val p: Offset = ellipticPoint(fullTurn * step / 96)
            assertTrue("step $step x not finite: ${p.x}", p.x.isFinite())
            assertTrue("step $step y not finite: ${p.y}", p.y.isFinite())
            assertTrue("step $step x out of range: ${p.x}", p.x >= -1f && p.x <= 1f)
            assertTrue("step $step y out of range: ${p.y}", p.y >= -1f && p.y <= 1f)
        }
    }

    @Test fun curveIsMirroredAcrossTheHorizontalAxis() {
        // cos is even and the y sign follows sin, so the point at
        // -angle must be the mirror image of the point at +angle.
        for (step in 1..24) {
            val a = fullTurn * step / 96
            val up = ellipticPoint(a)
            val down = ellipticPoint(-a)
            assertEquals(up.x, down.x, 1e-4f)
            assertEquals(up.y, -down.y, 1e-4f)
        }
    }

    @Test fun fullTurnWrapsBackToTheStartPoint() {
        val start = ellipticPoint(0f)
        val wrapped = ellipticPoint(fullTurn)
        assertEquals(start.x, wrapped.x, 1e-4f)
        assertEquals(start.y, wrapped.y, 1e-4f)
    }
}
