package app.pulselink.android.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.sp
import app.pulselink.android.R

val VazirmatnFontFamily = FontFamily(
    Font(R.font.vazirmatn_regular, FontWeight.Normal),
    Font(R.font.vazirmatn_medium, FontWeight.Medium),
    Font(R.font.vazirmatn_semibold, FontWeight.SemiBold),
    Font(R.font.vazirmatn_bold, FontWeight.Bold),
)

fun buildPulseTypography(isPersian: Boolean): Typography {
    val family = if (isPersian) VazirmatnFontFamily else FontFamily.SansSerif
    val tightTracking = if (isPersian) 0.sp else (-0.4).sp
    val slightTracking = if (isPersian) 0.sp else (-0.2).sp
    val labelTracking = if (isPersian) 0.sp else 0.5.sp
    return Typography(
        headlineMedium = TextStyle(
            fontFamily = family,
            fontWeight = FontWeight.SemiBold,
            fontSize = 22.sp,
            lineHeight = if (isPersian) 32.sp else 28.sp,
            letterSpacing = tightTracking,
        ),
        titleLarge = TextStyle(
            fontFamily = family,
            fontWeight = FontWeight.SemiBold,
            fontSize = 18.sp,
            lineHeight = if (isPersian) 28.sp else 24.sp,
            letterSpacing = slightTracking,
        ),
        titleMedium = TextStyle(
            fontFamily = family,
            fontWeight = FontWeight.Medium,
            fontSize = 15.sp,
            lineHeight = if (isPersian) 24.sp else 20.sp,
        ),
        bodyLarge = TextStyle(
            fontFamily = family,
            fontWeight = FontWeight.Normal,
            fontSize = 14.sp,
            lineHeight = if (isPersian) 24.sp else 20.sp,
        ),
        bodyMedium = TextStyle(
            fontFamily = family,
            fontWeight = FontWeight.Normal,
            fontSize = 13.sp,
            lineHeight = if (isPersian) 22.sp else 18.sp,
        ),
        labelMedium = TextStyle(
            fontFamily = family,
            fontWeight = FontWeight.Medium,
            fontSize = 11.sp,
            lineHeight = if (isPersian) 18.sp else 14.sp,
            letterSpacing = labelTracking,
        ),
        labelSmall = TextStyle(
            fontFamily = family,
            fontWeight = FontWeight.Medium,
            fontSize = 10.sp,
            lineHeight = if (isPersian) 16.sp else 12.sp,
            letterSpacing = labelTracking,
        ),
    )
}

@Composable
@ReadOnlyComposable
fun monoTextStyle(): TextStyle = TextStyle(
    fontFamily = FontFamily.Monospace,
    fontWeight = FontWeight.Medium,
    fontSize = 13.sp,
    lineHeight = 18.sp,
    color = pulseColors().textPrimary,
    textDirection = TextDirection.Ltr,
)
