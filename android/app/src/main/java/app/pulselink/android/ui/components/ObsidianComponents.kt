package app.pulselink.android.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.pulselink.android.ui.theme.VazirmatnFontFamily
import app.pulselink.android.ui.theme.pulseColors

@Composable
fun ObsidianCard(
    modifier: Modifier = Modifier,
    containerColor: Color = pulseColors().surface,
    borderColor: Color = pulseColors().border,
    contentPadding: PaddingValues = PaddingValues(16.dp),
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(14.dp)
    val baseMod = modifier
        .fillMaxWidth()
        .clip(shape)
        .background(containerColor)
        .border(1.dp, borderColor, shape)
        .let { if (onClick != null) it.clickable(onClick = onClick) else it }

    Column(
        modifier = baseMod.padding(contentPadding),
        content = content,
    )
}

@Composable
fun SectionLabel(
    text: String,
    modifier: Modifier = Modifier,
) {
    val colors = pulseColors()
    val isRtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    Text(
        text = if (isRtl) text else text.uppercase(),
        style = MaterialTheme.typography.labelMedium.copy(
            fontSize = if (isRtl) 12.sp else 11.sp,
            letterSpacing = if (isRtl) 0.sp else 1.1.sp,
            color = colors.textMuted,
        ),
        modifier = modifier.padding(horizontal = 4.dp),
    )
}

@Composable
fun StatusPill(
    label: String,
    dotColor: Color,
    textColor: Color = pulseColors().textSecondary,
    containerColor: Color = pulseColors().elevated,
    borderColor: Color = pulseColors().border,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
) {
    Surface(
        modifier = modifier.then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier),
        shape = RoundedCornerShape(999.dp),
        color = containerColor,
        border = BorderStroke(1.dp, borderColor),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(7.dp)
                    .clip(CircleShape)
                    .background(dotColor),
            )
            Text(
                text = label,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                style = MaterialTheme.typography.labelMedium.copy(
                    color = textColor,
                    fontSize = 11.5.sp,
                    textDirection = TextDirection.Content,
                ),
            )
        }
    }
}

enum class ObsidianButtonTone { Primary, Secondary, Accent, Danger }

@Composable
fun ObsidianButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    tone: ObsidianButtonTone = ObsidianButtonTone.Secondary,
    enabled: Boolean = true,
    height: Dp = 40.dp,
    leadingIcon: (@Composable () -> Unit)? = null,
) {
    val colors = pulseColors()
    val (bg, fg, border) = when (tone) {
        ObsidianButtonTone.Primary -> Triple(colors.textPrimary, colors.canvas, Color.Transparent)
        ObsidianButtonTone.Secondary -> Triple(colors.elevated, colors.textPrimary, colors.border)
        ObsidianButtonTone.Accent -> Triple(
            colors.indigoSoft,
            colors.indigo,
            colors.indigo.copy(alpha = 0.35f),
        )
        ObsidianButtonTone.Danger -> Triple(
            colors.roseSoft,
            colors.rose,
            colors.rose.copy(alpha = 0.28f),
        )
    }

    Button(
        onClick = onClick,
        enabled = enabled,
        shape = RoundedCornerShape(10.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = bg,
            contentColor = fg,
            disabledContainerColor = bg.copy(alpha = 0.45f),
            disabledContentColor = fg.copy(alpha = 0.45f),
        ),
        border = if (border != Color.Transparent) BorderStroke(1.dp, border) else null,
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
        modifier = modifier.defaultMinSize(minHeight = height),
    ) {
        if (leadingIcon != null) {
            leadingIcon()
            Spacer(modifier = Modifier.width(6.dp))
        }
        Text(
            text = text,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            style = MaterialTheme.typography.titleSmall.copy(
                color = fg.copy(alpha = if (enabled) 1f else 0.5f),
                fontWeight = FontWeight.Medium,
            ),
        )
    }
}

@Composable
fun ObsidianTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    placeholder: String,
    modifier: Modifier = Modifier,
    monospace: Boolean = false,
    singleLine: Boolean = true,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    trailing: (@Composable () -> Unit)? = null,
) {
    val colors = pulseColors()
    val isRtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val bodyFontFamily = if (monospace) {
        FontFamily.Monospace
    } else if (isRtl) {
        VazirmatnFontFamily
    } else {
        FontFamily.SansSerif
    }
    var focused by remember { mutableStateOf(false) }

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium.copy(color = colors.textSecondary),
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(colors.elevated)
                .border(
                    width = 1.dp,
                    color = if (focused) colors.indigo.copy(alpha = 0.65f) else colors.border,
                    shape = RoundedCornerShape(10.dp),
                )
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(modifier = Modifier.weight(1f)) {
                if (value.isEmpty()) {
                    Text(
                        text = placeholder,
                        style = TextStyle(
                            fontFamily = bodyFontFamily,
                            fontSize = 13.5.sp,
                            color = colors.textMuted,
                            textDirection = if (monospace) TextDirection.Ltr else TextDirection.Content,
                        ),
                    )
                }
                BasicTextField(
                    value = value,
                    onValueChange = onValueChange,
                    singleLine = singleLine,
                    keyboardOptions = keyboardOptions,
                    keyboardActions = keyboardActions,
                    visualTransformation = visualTransformation,
                    cursorBrush = SolidColor(colors.indigo),
                    textStyle = TextStyle(
                        fontFamily = bodyFontFamily,
                        fontSize = 13.5.sp,
                        color = colors.textPrimary,
                        textDirection = if (monospace) TextDirection.Ltr else TextDirection.Content,
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .onFocusChanged { focused = it.isFocused },
                )
            }
            if (trailing != null) {
                Spacer(modifier = Modifier.width(8.dp))
                trailing()
            }
        }
    }
}

@Composable
fun ObsidianSwitch(
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    enabled: Boolean = true,
) {
    val colors = pulseColors()
    Switch(
        checked = checked,
        onCheckedChange = onCheckedChange,
        enabled = enabled,
        colors = SwitchDefaults.colors(
            checkedThumbColor = Color.White,
            checkedTrackColor = colors.indigo,
            checkedBorderColor = colors.indigo.copy(alpha = 0.5f),
            uncheckedThumbColor = colors.textSecondary,
            uncheckedTrackColor = colors.elevated,
            uncheckedBorderColor = colors.borderStrong,
        ),
    )
}

@Composable
fun <T> SegmentedSelector(
    options: List<Pair<T, String>>,
    selected: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = pulseColors()
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(colors.elevated)
            .border(1.dp, colors.border, RoundedCornerShape(10.dp))
            .padding(3.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        options.forEach { (item, label) ->
            val active = item == selected
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(8.dp))
                    .background(if (active) colors.surface else Color.Transparent)
                    .then(
                        if (active) Modifier.border(1.dp, colors.borderStrong, RoundedCornerShape(8.dp))
                        else Modifier,
                    )
                    .clickable { onSelect(item) }
                    .padding(vertical = 8.dp, horizontal = 6.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = label,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    textAlign = TextAlign.Center,
                    style = MaterialTheme.typography.bodyMedium.copy(
                        fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                        color = if (active) colors.textPrimary else colors.textSecondary,
                    ),
                )
            }
        }
    }
}
