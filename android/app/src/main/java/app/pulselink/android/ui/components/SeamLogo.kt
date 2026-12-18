package app.pulselink.android.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.pulselink.android.ui.theme.pulseColors

/**
 * Seam master geometric emblem:
 * 180-degree rotationally symmetric interlocking chamfered C-blocks forming
 * a negative-space "S" on an obsidian #09090B backing.
 */
@Composable
fun SeamLogo(
    modifier: Modifier = Modifier,
    size: Dp = 32.dp,
    tile: Boolean = true,
    monochrome: Boolean = false,
) {
    val isDark = pulseColors().isDark
    val borderStrokeColor = if (isDark) Color(0x1AFFFFFF) else Color(0x1F0F172A)

    Canvas(modifier = modifier.size(size)) {
        val sx = this.size.width / 100f
        val sy = this.size.height / 100f

        if (tile && !monochrome) {
            val corner = this.size.minDimension * 0.22f
            drawRoundRect(
                color = Color(0xFF09090B),
                cornerRadius = CornerRadius(corner, corner),
            )
            drawRoundRect(
                color = borderStrokeColor,
                cornerRadius = CornerRadius(corner, corner),
                style = Stroke(width = 1.dp.toPx()),
            )
        }

        scale(scaleX = sx, scaleY = sy, pivot = androidx.compose.ui.geometry.Offset.Zero) {
            val topPath = Path().apply {
                moveTo(26f, 20f)
                lineTo(64f, 20f)
                lineTo(64f, 32f)
                lineTo(32f, 32f)
                lineTo(32f, 52f)
                lineTo(64f, 52f)
                lineTo(64f, 64f)
                lineTo(20f, 64f)
                lineTo(20f, 26f)
                close()
            }
            val bottomPath = Path().apply {
                moveTo(36f, 36f)
                lineTo(80f, 36f)
                lineTo(80f, 74f)
                lineTo(74f, 80f)
                lineTo(36f, 80f)
                lineTo(36f, 68f)
                lineTo(68f, 68f)
                lineTo(68f, 48f)
                lineTo(36f, 48f)
                close()
            }

            drawPath(
                path = topPath,
                color = if (monochrome) Color.White else Color(0xFFF4F4F5),
            )
            drawPath(
                path = bottomPath,
                color = if (monochrome) Color.White else Color(0xFF6366F1),
            )
        }
    }
}
