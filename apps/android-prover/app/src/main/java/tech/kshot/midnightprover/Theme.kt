package tech.kshot.midnightprover

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.pow

/** Dark launch-site palette. Status colors accompany a label or icon. */
object MidnightPalette {
    val Abyss = Color(0xFF060910)
    val DeepSpace = Abyss
    val Nebula = Color(0xFF101722)
    val NebulaHigh = Color(0xFF192535)
    val ActiveSurface = Color(0xFF173641)
    val Starlight = Color(0xFFEFF6F7)
    val Moonlight = Color(0xFFBDCCD8)
    val DimStar = Color(0xFFA2B4C4)
    val Violet = Color(0xFFA8A0FF)
    val VioletText = Color(0xFFCBC3FF)
    val ButtonStart = Color(0xFFA5FFF3)
    val ButtonEnd = Color(0xFFAFB8FF)
    val ActionInk = Color(0xFF08131C)
    val ProofGlow = Color(0xFF83FFF1)
    val WarningAmber = Color(0xFFF9CA85)
    val ErrorRose = Color(0xFFFFB4C3)
    val Hairline = Color(0xFF304359)
    val FieldBorder = Color(0xFF778BA4)

    val BrandGradient = Brush.linearGradient(listOf(ButtonStart, ButtonEnd))
    val BadgeGradient = Brush.linearGradient(listOf(ActiveSurface, NebulaHigh))
}

/** WCAG 2.x contrast ratio. Pure + tested. */
object Contrast {
    private fun channel(c: Float): Double =
        if (c <= 0.03928f) c / 12.92 else ((c + 0.055) / 1.055).pow(2.4)

    fun luminance(c: Color): Double = 0.2126 * channel(c.red) + 0.7152 * channel(c.green) + 0.0722 * channel(c.blue)

    fun ratio(a: Color, b: Color): Double {
        val la = luminance(a); val lb = luminance(b)
        return (maxOf(la, lb) + 0.05) / (minOf(la, lb) + 0.05)
    }
}

private val MidnightScheme = darkColorScheme(
    primary = MidnightPalette.ProofGlow,
    onPrimary = MidnightPalette.ActionInk,
    primaryContainer = MidnightPalette.ButtonEnd,
    onPrimaryContainer = MidnightPalette.ActionInk,
    secondary = MidnightPalette.VioletText,
    onSecondary = MidnightPalette.ActionInk,
    tertiary = MidnightPalette.WarningAmber,
    onTertiary = MidnightPalette.ActionInk,
    background = MidnightPalette.DeepSpace,
    onBackground = MidnightPalette.Starlight,
    surface = MidnightPalette.Nebula,
    onSurface = MidnightPalette.Starlight,
    surfaceVariant = MidnightPalette.NebulaHigh,
    onSurfaceVariant = MidnightPalette.Moonlight,
    surfaceContainer = MidnightPalette.Nebula,
    surfaceContainerHigh = MidnightPalette.NebulaHigh,
    outline = MidnightPalette.FieldBorder,
    outlineVariant = MidnightPalette.Hairline,
    error = MidnightPalette.ErrorRose,
    onError = MidnightPalette.ActionInk
)

private val base = Typography()
private val MidnightTypography = Typography(
    displaySmall = base.displaySmall.copy(fontWeight = FontWeight.SemiBold, letterSpacing = (-0.5).sp),
    headlineLarge = base.headlineLarge.copy(fontWeight = FontWeight.SemiBold, letterSpacing = (-0.5).sp),
    headlineMedium = base.headlineMedium.copy(fontWeight = FontWeight.SemiBold),
    headlineSmall = base.headlineSmall.copy(fontWeight = FontWeight.SemiBold),
    titleLarge = base.titleLarge.copy(fontWeight = FontWeight.SemiBold),
    titleMedium = base.titleMedium.copy(fontWeight = FontWeight.SemiBold),
    labelLarge = base.labelLarge.copy(fontWeight = FontWeight.SemiBold, letterSpacing = 0.4.sp),
    labelSmall = base.labelSmall.copy(fontWeight = FontWeight.SemiBold, letterSpacing = 1.4.sp)
)

/** Monospace style for hex, addresses and URLs. */
val MonoStyle = TextStyle(fontFamily = FontFamily.Monospace, fontSize = 13.sp, lineHeight = 18.sp)

/** True when animations should be reduced (system "remove animations" or the in-app switch). */
val LocalReduceMotion = staticCompositionLocalOf { false }

@Composable
fun MidnightProverTheme(reduceMotion: Boolean = false, content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalReduceMotion provides reduceMotion) {
        MaterialTheme(
            colorScheme = MidnightScheme,
            typography = MidnightTypography,
            shapes = Shapes(
                small = RoundedCornerShape(10.dp),
                medium = RoundedCornerShape(16.dp),
                large = RoundedCornerShape(24.dp)
            ),
            content = content
        )
    }
}
