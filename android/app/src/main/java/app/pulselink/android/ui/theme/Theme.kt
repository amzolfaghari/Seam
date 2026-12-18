package app.pulselink.android.ui.theme

import androidx.activity.compose.LocalActivityResultRegistryOwner
import androidx.activity.compose.LocalOnBackPressedDispatcherOwner
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ProvidedValue
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import app.pulselink.android.data.AppLanguage
import app.pulselink.android.data.AppThemeMode
import app.pulselink.android.util.withAppLocale

private val PulseDarkColorScheme = darkColorScheme(
    primary = DarkPulsePalette.indigo,
    onPrimary = Color.White,
    secondary = DarkPulsePalette.violet,
    onSecondary = Color.White,
    tertiary = DarkPulsePalette.emerald,
    background = DarkPulsePalette.canvas,
    onBackground = DarkPulsePalette.textPrimary,
    surface = DarkPulsePalette.surface,
    onSurface = DarkPulsePalette.textPrimary,
    surfaceVariant = DarkPulsePalette.elevated,
    onSurfaceVariant = DarkPulsePalette.textSecondary,
    outline = DarkPulsePalette.border,
    error = DarkPulsePalette.rose,
    onError = Color.White,
)

private val PulseLightColorScheme = lightColorScheme(
    primary = LightPulsePalette.indigo,
    onPrimary = Color.White,
    secondary = LightPulsePalette.violet,
    onSecondary = Color.White,
    tertiary = LightPulsePalette.emerald,
    background = LightPulsePalette.canvas,
    onBackground = LightPulsePalette.textPrimary,
    surface = LightPulsePalette.surface,
    onSurface = LightPulsePalette.textPrimary,
    surfaceVariant = LightPulsePalette.elevated,
    onSurfaceVariant = LightPulsePalette.textSecondary,
    outline = LightPulsePalette.border,
    error = LightPulsePalette.rose,
    onError = Color.White,
)

@Composable
fun isPulseDarkTheme(themeMode: AppThemeMode): Boolean = when (themeMode) {
    AppThemeMode.DARK -> true
    AppThemeMode.LIGHT -> false
    AppThemeMode.SYSTEM -> isSystemInDarkTheme()
}

@Composable
fun PulseLinkTheme(
    themeMode: AppThemeMode = AppThemeMode.DARK,
    language: AppLanguage = AppLanguage.EN,
    content: @Composable () -> Unit,
) {
    val isDark = isPulseDarkTheme(themeMode)
    val palette = if (isDark) DarkPulsePalette else LightPulsePalette
    val colorScheme = if (isDark) PulseDarkColorScheme else PulseLightColorScheme

    val baseContext = LocalContext.current
    val activityResultRegistryOwner = LocalActivityResultRegistryOwner.current
    val onBackPressedDispatcherOwner = LocalOnBackPressedDispatcherOwner.current
    val localizedContext = remember(baseContext, language) {
        baseContext.withAppLocale(language)
    }
    val localizedConfig = remember(localizedContext) {
        localizedContext.resources.configuration
    }
    val isPersian = language == AppLanguage.FA
    val layoutDirection = if (isPersian) LayoutDirection.Rtl else LayoutDirection.Ltr
    val typography = remember(isPersian) { buildPulseTypography(isPersian) }

    val providedValues = buildList<ProvidedValue<*>> {
        add(LocalPulsePalette provides palette)
        add(LocalContext provides localizedContext)
        add(LocalConfiguration provides localizedConfig)
        add(LocalLayoutDirection provides layoutDirection)
        if (activityResultRegistryOwner != null) {
            add(LocalActivityResultRegistryOwner provides activityResultRegistryOwner)
        }
        if (onBackPressedDispatcherOwner != null) {
            add(LocalOnBackPressedDispatcherOwner provides onBackPressedDispatcherOwner)
        }
    }.toTypedArray()

    CompositionLocalProvider(*providedValues) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = typography,
            content = content,
        )
    }
}
