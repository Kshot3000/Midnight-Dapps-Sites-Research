package tech.kshot.midnightprover

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlin.math.cos
import kotlin.math.sign
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

private const val FullTurn = 6.2831855f

/**
 * Compact component of y² = x³ − x, centered and scaled for the canvas.
 * Internal (not private) so Ap41EllipticPointTest can pin the geometry
 * the launch background's curve path and orbiting dot are built from.
 */
internal fun ellipticPoint(angle: Float): Offset {
    val x = -(1f + cos(angle)) / 2f
    val y = sign(sin(angle)) * sqrt((x * x * x - x).coerceAtLeast(0f))
    return Offset(2f * (x + .5f), y * 1.6f)
}

private fun DrawScope.drawOrbit(
    curve: Path,
    origin: Offset,
    radius: Float,
    angle: Float,
    phase: Float,
    color: Color
) {
    if (radius <= 0f) return
    withTransform({
        translate(origin.x, origin.y)
        rotate(angle, Offset.Zero)
        scale(radius, radius * .57f, Offset.Zero)
    }) {
        drawPath(curve, color.copy(alpha = .08f), style = Stroke(5.dp.toPx() / radius))
        drawPath(curve, color.copy(alpha = .24f), style = Stroke(1.dp.toPx() / radius))
        drawCircle(color.copy(alpha = .65f), 2.2.dp.toPx() / radius, center = ellipticPoint(phase))
    }
}

/** Quiet elliptic traces behind the controls. Motion follows the app's accessibility setting. */
@Composable
fun StarfieldBackground(modifier: Modifier = Modifier, animate: Boolean = true) {
    val reduce = LocalReduceMotion.current || !animate
    val stars = remember {
        val rnd = Random(20261124)
        List(52) { Triple(rnd.nextFloat(), rnd.nextFloat(), 0.45f + rnd.nextFloat() * 0.55f) }
    }
    val curve = remember {
        Path().apply {
            moveTo(-1f, 0f)
            for (step in 1..96) {
                val point = ellipticPoint(FullTurn * step / 96)
                lineTo(point.x, point.y)
            }
            close()
        }
    }
    val phase = if (reduce) null else {
        val transition = rememberInfiniteTransition(label = "orbit")
        transition.animateFloat(
            0f, FullTurn, infiniteRepeatable(tween(14000, easing = LinearEasing), RepeatMode.Restart), label = "phase"
        )
    }
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(MidnightPalette.Abyss)
            .clearAndSetSemantics { }
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val orbitCenter = Offset(size.width * .9f, size.height * .18f)
            val orbitRadius = size.minDimension * .66f
            val angle = phase?.value ?: 1.2f
            drawCircle(
                brush = Brush.radialGradient(
                    listOf(MidnightPalette.Violet.copy(alpha = .17f), Color.Transparent),
                    center = orbitCenter,
                    radius = orbitRadius
                ),
                radius = orbitRadius,
                center = orbitCenter
            )
            drawOrbit(curve, orbitCenter + Offset(0f, sin(angle) * 8.dp.toPx()), orbitRadius, -32f, angle, MidnightPalette.ProofGlow)
            drawOrbit(curve, Offset(size.width * .1f, size.height * .66f), orbitRadius * .74f, 31f, FullTurn - angle, MidnightPalette.Violet)
            stars.forEachIndexed { i, (fx, fy, r) ->
                val opacity = .12f + .04f * sin(angle + i * 1.7f)
                drawCircle(MidnightPalette.ProofGlow.copy(alpha = opacity), r.dp.toPx(), Offset(fx * size.width, fy * size.height))
            }
        }
    }
}

/** Status orb adds a glow to the status icon and label. Pulses unless reduced motion. */
@Composable
fun StatusOrb(color: Color, pulsing: Boolean, modifier: Modifier = Modifier) {
    val reduce = LocalReduceMotion.current
    val pulse = if (reduce || !pulsing) 1f else {
        val t = rememberInfiniteTransition(label = "orb")
        val p by t.animateFloat(0.7f, 1f, infiniteRepeatable(tween(1400), RepeatMode.Reverse), label = "pulse")
        p
    }
    Box(modifier = modifier.size(44.dp).clearAndSetSemantics { }) {
        Box(
            Modifier.fillMaxSize().clip(CircleShape)
                .background(Brush.radialGradient(listOf(color.copy(alpha = 0.45f * pulse), Color.Transparent)))
        )
        Box(Modifier.size(14.dp).clip(CircleShape).background(color).align(Alignment.Center))
    }
}

/**
 * CLAUDE-AP-40: sweep of the proving ring's arc, in degrees. Reduced
 * motion gets the near-full 300° static arc the ring had before the
 * PR #653 graphics polish (which hardcoded 110° for both modes, so a
 * static ring looked like a frozen spinner); animated mode keeps the
 * polish's 110° travelling arc.
 */
internal fun provingRingSweepDegrees(reduceMotion: Boolean): Float = if (reduceMotion) 300f else 110f

/** Indeterminate proving ring with the elapsed time in the middle. Static arc when reduced motion. */
@Composable
fun ProvingRing(elapsedLabel: String, modifier: Modifier = Modifier) {
    val reduce = LocalReduceMotion.current
    val angle = if (reduce) 0f else {
        val t = rememberInfiniteTransition(label = "ring")
        val a by t.animateFloat(0f, 360f, infiniteRepeatable(tween(1600, easing = LinearEasing)), label = "angle")
        a
    }
    val ticks = remember {
        List(40) { tick ->
            val theta = FullTurn * tick / 40
            Offset(cos(theta), sin(theta))
        }
    }
    Box(modifier.size(152.dp), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize().padding(6.dp)) {
            val stroke = 4.dp.toPx()
            val radius = size.minDimension / 2 - 8.dp.toPx()
            if (radius <= 12.dp.toPx()) return@Canvas
            val arcOrigin = center - Offset(radius, radius)
            val arcSize = Size(radius * 2, radius * 2)
            drawCircle(
                Brush.radialGradient(
                    listOf(MidnightPalette.ActiveSurface, Color.Transparent), center, radius
                ),
                radius = radius,
                center = center
            )
            drawCircle(MidnightPalette.Hairline, radius = radius, style = Stroke(stroke))
            drawCircle(MidnightPalette.Violet.copy(alpha = .24f), radius = radius - 8.dp.toPx(), style = Stroke(1.dp.toPx()))
            ticks.forEachIndexed { index, direction ->
                val inset = (if (index % 5 == 0) 2 else 4).dp.toPx()
                drawLine(
                    MidnightPalette.ProofGlow.copy(alpha = if (index % 5 == 0) .64f else .28f),
                    center + direction * (radius + inset),
                    center + direction * (radius + 7.dp.toPx()),
                    strokeWidth = 1.dp.toPx()
                )
            }
            val sweep = provingRingSweepDegrees(reduce)
            rotate(angle - 90f, pivot = center) {
                drawArc(
                    MidnightPalette.ProofGlow.copy(alpha = .16f),
                    0f, sweep, false, arcOrigin, arcSize,
                    style = Stroke(8.dp.toPx(), cap = StrokeCap.Round)
                )
                drawArc(
                    Brush.sweepGradient(
                        0f to MidnightPalette.Violet,
                        .3f to MidnightPalette.ProofGlow,
                        .83f to MidnightPalette.ProofGlow,
                        1f to MidnightPalette.Violet,
                        center = center
                    ),
                    0f, sweep, false, arcOrigin, arcSize,
                    style = Stroke(stroke, cap = StrokeCap.Round)
                )
                val end = FullTurn * sweep / 360f
                drawCircle(MidnightPalette.WarningAmber, 2.8.dp.toPx(), center + Offset(cos(end), sin(end)) * radius)
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(elapsedLabel, style = MaterialTheme.typography.headlineSmall, color = MidnightPalette.Starlight)
            Text("elapsed", style = MaterialTheme.typography.labelMedium, color = MidnightPalette.Moonlight)
        }
    }
}

/** Re-composes every [periodMs] while [running]; returns now in millis. */
@Composable
fun rememberTicker(running: Boolean, periodMs: Long = 250): Long {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(running) {
        while (running) { now = System.currentTimeMillis(); delay(periodMs) }
        now = System.currentTimeMillis()
    }
    return now
}

/** Primary call-to-action with a cyan-to-violet gradient. At least 52dp tall. */
@Composable
fun GradientButton(
    text: String,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null
) {
    Button(
        onClick = onClick,
        enabled = enabled,
        colors = ButtonDefaults.buttonColors(
            containerColor = Color.Transparent, disabledContainerColor = Color.Transparent,
            contentColor = MidnightPalette.ActionInk, disabledContentColor = MidnightPalette.DimStar
        ),
        contentPadding = ButtonDefaults.ContentPadding,
        modifier = modifier
            .heightIn(min = 52.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(
                if (enabled) MidnightPalette.BrandGradient
                else Brush.linearGradient(listOf(MidnightPalette.NebulaHigh, MidnightPalette.NebulaHigh))
            )
    ) {
        if (icon != null) { Icon(icon, contentDescription = null, Modifier.size(20.dp)); Spacer(Modifier.width(8.dp)) }
        Text(text, style = MaterialTheme.typography.labelLarge)
    }
}

/** Secondary outlined action, 48dp minimum. */
@Composable
fun GhostButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    enabled: Boolean = true,
    accent: Color = MidnightPalette.Starlight
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        border = androidx.compose.foundation.BorderStroke(1.dp, if (enabled) MidnightPalette.Hairline.copy(alpha = 1f) else MidnightPalette.Hairline),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = accent, disabledContentColor = MidnightPalette.DimStar),
        shape = RoundedCornerShape(14.dp),
        modifier = modifier.heightIn(min = 48.dp)
    ) {
        if (icon != null) { Icon(icon, contentDescription = null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)) }
        Text(text, style = MaterialTheme.typography.labelLarge)
    }
}

@Composable
fun LinkButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    color: Color = MidnightPalette.VioletText
) {
    TextButton(onClick = onClick, modifier = modifier.heightIn(min = 48.dp)) {
        Text(text, color = color, style = MaterialTheme.typography.labelLarge)
    }
}

/** Near-black card with a subtle surface gradient and hairline border. */
@Composable
fun MidnightCard(
    modifier: Modifier = Modifier,
    borderColor: Color = MidnightPalette.Hairline,
    contentPadding: Dp = 20.dp,
    content: @Composable ColumnScope.() -> Unit
) {
    val shape = MaterialTheme.shapes.large
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(Brush.verticalGradient(listOf(MidnightPalette.NebulaHigh, MidnightPalette.Nebula)))
            .border(1.dp, borderColor, shape)
            .padding(contentPadding),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        content = content
    )
}

/** Small rounded label chip. */
@Composable
fun MidnightChip(text: String, accent: Color = MidnightPalette.ProofGlow, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(50))
            .border(1.dp, accent.copy(alpha = 0.55f), RoundedCornerShape(50))
            .background(MidnightPalette.NebulaHigh.copy(alpha = 0.6f))
            .padding(horizontal = 10.dp, vertical = 5.dp)
    ) {
        Text(text, color = accent, style = MaterialTheme.typography.labelMedium)
    }
}

/** Uppercase overline for sections, announced as a heading. */
@Composable
fun SectionLabel(text: String, modifier: Modifier = Modifier) {
    Text(
        text.uppercase(),
        style = MaterialTheme.typography.labelSmall,
        color = MidnightPalette.ProofGlow,
        modifier = modifier.semantics { heading() }
    )
}

/** The Midnight token symbol — a ring with three stacked squares — drawn as a vector. */
@Composable
fun MidnightTokenMark(modifier: Modifier = Modifier, tint: Color = MidnightPalette.Starlight) {
    Icon(
        painter = androidx.compose.ui.res.painterResource(R.drawable.ic_midnight_token),
        contentDescription = null, tint = tint, modifier = modifier
    )
}

/** Screen title block. */
@Composable
fun ScreenHeader(overline: String, title: String, subtitle: String? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            val shape = MaterialTheme.shapes.small
            Box(
                Modifier.size(48.dp)
                    .clip(shape)
                    .background(MidnightPalette.BadgeGradient)
                    .border(1.dp, MidnightPalette.Hairline, shape),
                contentAlignment = Alignment.Center
            ) {
                MidnightTokenMark(Modifier.size(30.dp), tint = MidnightPalette.ProofGlow)
            }
            Column(modifier = Modifier.weight(1f, fill = false)) {
                SectionLabel(overline)
                Text(title, style = MaterialTheme.typography.headlineLarge, color = MidnightPalette.Starlight,
                    modifier = Modifier.semantics { heading() })
            }
        }
        if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = MidnightPalette.Moonlight)
        MidnightChip(if (BuildConfig.MAINNET_CANDIDATE) "Mainnet candidate · Ledger 9" else Copy.TESTNET_CHIP, MidnightPalette.WarningAmber, Modifier.testTag("testnet-chip"))
    }
}

/** Label/value pair row. */
@Composable
fun FactRow(label: String, value: String, valueColor: Color = MidnightPalette.Starlight, mono: Boolean = false) {
    Row(
        Modifier.fillMaxWidth().semantics(mergeDescendants = true) { },
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.Top
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = MidnightPalette.Moonlight, modifier = Modifier.weight(0.42f))
        Text(
            value,
            style = if (mono) MonoStyle else MaterialTheme.typography.bodyMedium,
            color = valueColor,
            textAlign = TextAlign.End,
            modifier = Modifier.weight(0.58f)
        )
    }
}

enum class Tone(val color: Color) {
    INFO(MidnightPalette.ProofGlow), WARN(MidnightPalette.WarningAmber), ERROR(MidnightPalette.ErrorRose), NEUTRAL(MidnightPalette.Moonlight)
}

/** Empty / error / info state with an optional action. Announced as one unit. */
@Composable
fun StateMessage(
    icon: ImageVector,
    title: String,
    message: String,
    tone: Tone = Tone.NEUTRAL,
    modifier: Modifier = Modifier,
    action: (@Composable () -> Unit)? = null
) {
    MidnightCard(modifier = modifier, borderColor = if (tone == Tone.NEUTRAL) MidnightPalette.Hairline else tone.color.copy(alpha = 0.5f)) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(14.dp),
            verticalAlignment = Alignment.Top,
            modifier = Modifier.semantics(mergeDescendants = true) { contentDescription = "$title. $message" }
        ) {
            Box(
                Modifier.size(40.dp).clip(CircleShape).background(tone.color.copy(alpha = 0.14f)),
                contentAlignment = Alignment.Center
            ) { Icon(icon, contentDescription = null, tint = tone.color, modifier = Modifier.size(22.dp)) }
            Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium, color = MidnightPalette.Starlight)
                Text(message, style = MaterialTheme.typography.bodyMedium, color = MidnightPalette.Moonlight)
            }
        }
        if (action != null) action()
    }
}

/** Material "content_copy" glyph, drawn here so the app doesn't pull in material-icons-extended. */
val CopyIcon: androidx.compose.ui.graphics.vector.ImageVector by lazy {
    androidx.compose.ui.graphics.vector.ImageVector.Builder(
        name = "ContentCopy", defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f,
    ).addPath(
        pathData = androidx.compose.ui.graphics.vector.addPathNodes(
            "M16,1H4C2.9,1 2,1.9 2,3v14h2V3h12V1zM19,5H8C6.9,5 6,5.9 6,7v14c0,1.1 0.9,2 2,2h11c1.1,0 2,-0.9 2,-2V7C21,5.9 20.1,5 19,5zM19,21H8V7h11V21z"
        ),
        fill = androidx.compose.ui.graphics.SolidColor(androidx.compose.ui.graphics.Color.Black),
    ).build()
}
