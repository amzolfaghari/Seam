package app.pulselink.android.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import app.pulselink.android.data.ActiveTransport
import app.pulselink.android.data.TransportMode

@Immutable
data class PulsePalette(
    val isDark: Boolean,
    val canvas: Color,
    val surface: Color,
    val elevated: Color,
    val navBar: Color,
    val border: Color,
    val borderStrong: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val indigo: Color,
    val indigoSoft: Color,
    val violet: Color,
    val wifiCyan: Color,
    val wifiCyanSoft: Color,
    val usbEmerald: Color,
    val usbEmeraldSoft: Color,
    val bluetoothBlue: Color,
    val bluetoothBlueSoft: Color,
    val emerald: Color,
    val emeraldSoft: Color,
    val amber: Color,
    val amberSoft: Color,
    val rose: Color,
    val roseSoft: Color,
) {
    fun accentFor(mode: TransportMode): Pair<Color, Color> = when (mode) {
        TransportMode.AUTO -> indigo to indigoSoft
        TransportMode.WIFI -> wifiCyan to wifiCyanSoft
        TransportMode.USB -> usbEmerald to usbEmeraldSoft
        TransportMode.BLUETOOTH -> bluetoothBlue to bluetoothBlueSoft
    }

    fun accentFor(transport: ActiveTransport): Pair<Color, Color> = when (transport) {
        ActiveTransport.WIFI -> wifiCyan to wifiCyanSoft
        ActiveTransport.USB -> usbEmerald to usbEmeraldSoft
        ActiveTransport.BLUETOOTH -> bluetoothBlue to bluetoothBlueSoft
    }
}

val DarkPulsePalette = PulsePalette(
    isDark = true,
    canvas = Color(0xFF09090B),
    surface = Color(0xFF111114),
    elevated = Color(0xFF16161A),
    navBar = Color(0xFF0D0D10),
    border = Color(0x14FFFFFF),
    borderStrong = Color(0x24FFFFFF),
    textPrimary = Color(0xFFFAFAFA),
    textSecondary = Color(0xFFA1A1AA),
    textMuted = Color(0xFF71717A),
    indigo = Color(0xFF6366F1),
    indigoSoft = Color(0x266366F1),
    violet = Color(0xFF8B5CF6),
    wifiCyan = Color(0xFF06B6D4),
    wifiCyanSoft = Color(0x2606B6D4),
    usbEmerald = Color(0xFF10B981),
    usbEmeraldSoft = Color(0x2610B981),
    bluetoothBlue = Color(0xFF3B82F6),
    bluetoothBlueSoft = Color(0x263B82F6),
    emerald = Color(0xFF10B981),
    emeraldSoft = Color(0x2610B981),
    amber = Color(0xFFF59E0B),
    amberSoft = Color(0x26F59E0B),
    rose = Color(0xFFEF4444),
    roseSoft = Color(0x26EF4444),
)

val LightPulsePalette = PulsePalette(
    isDark = false,
    canvas = Color(0xFFF8FAFC),
    surface = Color(0xFFFFFFFF),
    elevated = Color(0xFFF1F5F9),
    navBar = Color(0xFFFFFFFF),
    border = Color(0x170F172A),
    borderStrong = Color(0x260F172A),
    textPrimary = Color(0xFF09090B),
    textSecondary = Color(0xFF475569),
    textMuted = Color(0xFF64748B),
    indigo = Color(0xFF4F46E5),
    indigoSoft = Color(0x1F4F46E5),
    violet = Color(0xFF7C3AED),
    wifiCyan = Color(0xFF0891B2),
    wifiCyanSoft = Color(0x1F0891B2),
    usbEmerald = Color(0xFF059669),
    usbEmeraldSoft = Color(0x1F059669),
    bluetoothBlue = Color(0xFF2563EB),
    bluetoothBlueSoft = Color(0x1F2563EB),
    emerald = Color(0xFF059669),
    emeraldSoft = Color(0x1F059669),
    amber = Color(0xFFD97706),
    amberSoft = Color(0x1FD97706),
    rose = Color(0xFFDC2626),
    roseSoft = Color(0x1FDC2626),
)

val LocalPulsePalette = staticCompositionLocalOf { DarkPulsePalette }

@Composable
@ReadOnlyComposable
fun pulseColors(): PulsePalette = LocalPulsePalette.current

/**
 * Fixed dark vignette palette kept for the CameraX QR scanner surface so viewfinder
 * framing and white contrast stay crisp regardless of Light/Dark app theme.
 */
object QrVignetteColors {
    val Canvas = Color(0xFF09090B)
    val BorderStrong = Color(0x24FFFFFF)
    val Indigo = Color(0xFF6366F1)
    val IndigoSoft = Color(0x266366F1)
    val TextPrimary = Color(0xFFFAFAFA)
}
