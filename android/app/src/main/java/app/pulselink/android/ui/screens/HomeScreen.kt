package app.pulselink.android.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BatteryChargingFull
import androidx.compose.material.icons.rounded.BatteryStd
import androidx.compose.material.icons.rounded.Computer
import androidx.compose.material.icons.rounded.ContentPasteGo
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.LinkOff
import androidx.compose.material.icons.rounded.PowerSettingsNew
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material.icons.rounded.Terminal
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material.icons.rounded.WifiOff
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.pulselink.android.R
import app.pulselink.android.data.ActiveTransport
import app.pulselink.android.data.TransportMode
import app.pulselink.android.data.UserSettings
import app.pulselink.android.network.ConnectionState
import app.pulselink.android.network.EventLogEntry
import app.pulselink.android.network.LogDirection
import app.pulselink.android.network.TelemetrySnapshot
import app.pulselink.android.ui.components.ObsidianButton
import app.pulselink.android.ui.components.ObsidianButtonTone
import app.pulselink.android.ui.components.ObsidianCard
import app.pulselink.android.ui.components.SectionLabel
import app.pulselink.android.ui.components.StatusPill
import app.pulselink.android.ui.theme.monoTextStyle
import app.pulselink.android.ui.theme.pulseColors

@Composable
fun HomeScreen(
    connectionState: ConnectionState,
    telemetry: TelemetrySnapshot,
    settings: UserSettings?,
    eventLog: List<EventLogEntry>,
    onConnectClick: () -> Unit,
    onDisconnectClick: () -> Unit,
    onSelectConnectionMode: (TransportMode) -> Unit,
    onSendClipboardClick: () -> Unit,
    onOpenQrPairClick: () -> Unit,
    onClearLogClick: () -> Unit,
) {
    val colors = pulseColors()
    val mono = monoTextStyle()
    var logExpanded by remember { mutableStateOf(false) }

    val paired = settings?.pairedDesktop
    val mode = settings?.connectionMode ?: TransportMode.AUTO
    val isConnected = connectionState is ConnectionState.Connected

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // 1. Hero Connection Card
        item {
            HeroConnectionCard(
                connectionState = connectionState,
                pairedName = paired?.desktopName,
                pairedEndpoint = when {
                    paired == null -> null
                    mode == TransportMode.USB -> stringResource(R.string.home_usb_cable_tunnel)
                    mode == TransportMode.BLUETOOTH && !paired.btAddress.isNullOrBlank() ->
                        paired.btAddress
                    paired.host != "127.0.0.1" -> "${paired.host}:${paired.port}"
                    !paired.btAddress.isNullOrBlank() -> stringResource(R.string.home_bluetooth_paired)
                    else -> stringResource(R.string.home_usb_cable_tunnel)
                },
                connectionMode = mode,
                telemetry = telemetry,
                onConnectClick = onConnectClick,
                onDisconnectClick = onDisconnectClick,
                onSelectMode = onSelectConnectionMode,
                onPairClick = onOpenQrPairClick,
            )
        }

        // 2. Quick Actions Grid (2 Balanced Cards)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionLabel(stringResource(R.string.home_quick_actions))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    QuickActionCard(
                        title = stringResource(R.string.home_send_clipboard),
                        subtitle = stringResource(R.string.home_send_clipboard_sub),
                        icon = Icons.Rounded.ContentPasteGo,
                        accent = colors.indigo,
                        accentBg = colors.indigoSoft,
                        enabled = isConnected,
                        onClick = onSendClipboardClick,
                        modifier = Modifier.weight(1f),
                    )
                    QuickActionCard(
                        title = stringResource(R.string.home_scan_qr),
                        subtitle = stringResource(R.string.home_scan_qr_sub),
                        icon = Icons.Rounded.QrCodeScanner,
                        accent = colors.wifiCyan,
                        accentBg = colors.wifiCyanSoft,
                        enabled = true,
                        onClick = onOpenQrPairClick,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }

        // 3. Sync Telemetry + Collapsible Connection Activity
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionLabel(stringResource(R.string.home_live_telemetry))
                ObsidianCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                imageVector = if (telemetry.isCharging) {
                                    Icons.Rounded.BatteryChargingFull
                                } else {
                                    Icons.Rounded.BatteryStd
                                },
                                contentDescription = null,
                                tint = if (telemetry.isCharging) {
                                    colors.emerald
                                } else if (telemetry.batteryLevel <= 20) {
                                    colors.amber
                                } else {
                                    colors.textSecondary
                                },
                                modifier = Modifier.size(18.dp),
                            )
                            Text(
                                text = if (telemetry.isCharging) {
                                    stringResource(R.string.home_charging_suffix, telemetry.batteryLevel)
                                } else {
                                    "${telemetry.batteryLevel}%"
                                },
                                style = MaterialTheme.typography.titleMedium.copy(
                                    color = colors.textPrimary,
                                    textDirection = TextDirection.Content,
                                ),
                            )
                        }

                        StatusPill(
                            label = stringResource(
                                if (telemetry.wifiConnected) R.string.transport_wifi else R.string.status_disconnected,
                            ),
                            dotColor = if (telemetry.wifiConnected) colors.wifiCyan else colors.amber,
                            textColor = if (telemetry.wifiConnected) colors.textPrimary else colors.amber,
                        )
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        TelemetryStatBox(
                            label = stringResource(R.string.home_notifs_synced),
                            value = telemetry.notificationsSynced.toString(),
                            modifier = Modifier.weight(1f),
                        )
                        TelemetryStatBox(
                            label = stringResource(R.string.home_replies_handled),
                            value = telemetry.repliesHandled.toString(),
                            modifier = Modifier.weight(1f),
                        )
                        TelemetryStatBox(
                            label = stringResource(R.string.home_latency),
                            value = telemetry.latencyMs?.let {
                                stringResource(R.string.home_latency_ms, it)
                            } ?: "—",
                            modifier = Modifier.weight(1f),
                        )
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .background(colors.elevated)
                            .border(1.dp, colors.border, RoundedCornerShape(8.dp))
                            .clickable { logExpanded = !logExpanded }
                            .padding(horizontal = 12.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Terminal,
                            contentDescription = null,
                            tint = colors.indigo,
                            modifier = Modifier.size(15.dp),
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = "${stringResource(R.string.home_event_log)} (${eventLog.size})",
                            style = MaterialTheme.typography.bodyMedium.copy(
                                color = colors.textPrimary,
                                fontWeight = FontWeight.Medium,
                            ),
                            modifier = Modifier.weight(1f),
                        )
                        if (logExpanded && eventLog.isNotEmpty()) {
                            Text(
                                text = stringResource(R.string.home_clear),
                                style = MaterialTheme.typography.labelMedium.copy(
                                    color = colors.indigo,
                                ),
                                modifier = Modifier
                                    .clickable { onClearLogClick() }
                                    .padding(horizontal = 6.dp, vertical = 2.dp),
                            )
                        }
                        Icon(
                            imageVector = if (logExpanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                            contentDescription = null,
                            tint = colors.textSecondary,
                            modifier = Modifier.size(18.dp),
                        )
                    }

                    AnimatedVisibility(visible = logExpanded) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 10.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.elevated)
                                .border(1.dp, colors.border, RoundedCornerShape(10.dp))
                                .padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            if (eventLog.isEmpty()) {
                                Text(
                                    text = stringResource(R.string.home_no_events),
                                    style = MaterialTheme.typography.bodyMedium.copy(color = colors.textMuted),
                                )
                            } else {
                                eventLog.take(25).forEach { entry ->
                                    val dirColor = when (entry.direction) {
                                        LogDirection.IN -> colors.emerald
                                        LogDirection.OUT -> colors.indigo
                                        LogDirection.SYS -> colors.textSecondary
                                        LogDirection.ERR -> colors.rose
                                    }
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        Text(
                                            text = entry.timeLabel,
                                            style = mono.copy(
                                                fontSize = 11.sp,
                                                color = colors.textMuted,
                                            ),
                                        )
                                        Text(
                                            text = entry.direction.name,
                                            style = mono.copy(
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = dirColor,
                                            ),
                                        )
                                        Text(
                                            text = entry.summary,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                            style = mono.copy(
                                                fontSize = 11.sp,
                                                color = colors.textPrimary,
                                                textDirection = TextDirection.Content,
                                            ),
                                            modifier = Modifier.weight(1f),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HeroConnectionCard(
    connectionState: ConnectionState,
    pairedName: String?,
    pairedEndpoint: String?,
    connectionMode: TransportMode,
    telemetry: TelemetrySnapshot,
    onConnectClick: () -> Unit,
    onDisconnectClick: () -> Unit,
    onSelectMode: (TransportMode) -> Unit,
    onPairClick: () -> Unit,
) {
    val colors = pulseColors()
    val mono = monoTextStyle()
    val isConnected = connectionState is ConnectionState.Connected
    val isConnecting = connectionState is ConnectionState.Connecting
    val isAuthError = connectionState is ConnectionState.AuthError

    val borderColor = when {
        isConnected -> {
            val (accent, _) = colors.accentFor((connectionState as ConnectionState.Connected).transport)
            accent.copy(alpha = 0.35f)
        }
        isAuthError -> colors.rose.copy(alpha = 0.38f)
        else -> colors.border
    }

    ObsidianCard(borderColor = borderColor) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.weight(1f),
            ) {
                val iconTint = when (connectionState) {
                    is ConnectionState.Connected -> colors.accentFor(connectionState.transport).first
                    else -> colors.textSecondary
                }
                Box(
                    modifier = Modifier
                        .size(42.dp)
                        .clip(RoundedCornerShape(11.dp))
                        .background(colors.elevated)
                        .border(1.dp, colors.borderStrong, RoundedCornerShape(11.dp)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = if (pairedName != null) Icons.Rounded.Computer else Icons.Rounded.LinkOff,
                        contentDescription = null,
                        tint = iconTint,
                        modifier = Modifier.size(21.dp),
                    )
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = when (connectionState) {
                            is ConnectionState.Connected -> connectionState.desktopName
                            is ConnectionState.Connecting -> connectionState.desktopName
                            else -> pairedName ?: stringResource(R.string.home_no_pc_paired)
                        },
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        style = MaterialTheme.typography.titleMedium.copy(
                            color = colors.textPrimary,
                            textDirection = TextDirection.Content,
                        ),
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    val subtitle = when (connectionState) {
                        is ConnectionState.Connected -> when (connectionState.transport) {
                            ActiveTransport.USB -> stringResource(R.string.home_usb_cable_tunnel)
                            ActiveTransport.BLUETOOTH -> stringResource(R.string.transport_bluetooth)
                            ActiveTransport.WIFI -> "${connectionState.host}:${connectionState.port}"
                        }
                        is ConnectionState.Connecting -> {
                            val via = stringResource(connectionState.transport.labelRes())
                            stringResource(R.string.home_via_transport, via)
                        }
                        is ConnectionState.AuthError -> connectionState.reason
                        ConnectionState.Disconnected ->
                            pairedEndpoint ?: stringResource(R.string.home_scan_qr_hint)
                    }
                    val isMonoSubtitle = connectionState is ConnectionState.Connected &&
                        connectionState.transport == ActiveTransport.WIFI
                    Text(
                        text = subtitle,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        style = if (isMonoSubtitle) {
                            mono.copy(fontSize = 11.5.sp, color = colors.textSecondary)
                        } else {
                            MaterialTheme.typography.bodyMedium.copy(
                                fontSize = 12.sp,
                                color = if (isAuthError) colors.rose else colors.textSecondary,
                                textDirection = TextDirection.Content,
                            )
                        },
                    )
                }
            }

            if (connectionState is ConnectionState.Connected) {
                val (pillColor, pillBg) = colors.accentFor(connectionState.transport)
                StatusPill(
                    label = stringResource(connectionState.transport.labelRes()),
                    dotColor = pillColor,
                    textColor = pillColor,
                    containerColor = pillBg,
                    borderColor = pillColor.copy(alpha = 0.35f),
                )
            }
        }

        Spacer(modifier = Modifier.height(12.dp))

        // Quick 4-Mode Transport Switcher with distinct accents
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(colors.elevated)
                .border(1.dp, colors.border, RoundedCornerShape(10.dp))
                .padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            TransportMode.entries.forEach { mode ->
                val selected = mode == connectionMode
                val (activeTint, activeBg) = colors.accentFor(mode)
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(7.dp))
                        .background(if (selected) activeBg else Color.Transparent)
                        .then(
                            if (selected) {
                                Modifier.border(
                                    1.dp,
                                    activeTint.copy(alpha = 0.45f),
                                    RoundedCornerShape(7.dp),
                                )
                            } else {
                                Modifier
                            },
                        )
                        .clickable { onSelectMode(mode) }
                        .padding(vertical = 6.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = stringResource(mode.labelRes()),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        style = MaterialTheme.typography.labelMedium.copy(
                            fontSize = 11.sp,
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                            color = if (selected) activeTint else colors.textMuted,
                        ),
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(12.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                val (statusLabel, dotColor, statusTextColor) = when (connectionState) {
                    is ConnectionState.Connected -> Triple(
                        stringResource(R.string.status_connected),
                        colors.emerald,
                        colors.emerald,
                    )
                    is ConnectionState.Connecting -> Triple(
                        stringResource(R.string.status_connecting),
                        colors.amber,
                        colors.amber,
                    )
                    is ConnectionState.AuthError -> Triple(
                        connectionState.reason,
                        colors.rose,
                        colors.rose,
                    )
                    ConnectionState.Disconnected -> Triple(
                        stringResource(R.string.status_disconnected),
                        colors.textMuted,
                        colors.textSecondary,
                    )
                }
                StatusPill(
                    label = statusLabel,
                    dotColor = dotColor,
                    textColor = statusTextColor,
                )

                val latency = telemetry.latencyMs
                if (latency != null && isConnected) {
                    Text(
                        text = stringResource(R.string.home_latency_ms, latency),
                        style = mono.copy(fontSize = 11.sp, color = colors.textMuted),
                    )
                }
            }

            when {
                pairedName == null -> {
                    ObsidianButton(
                        text = stringResource(R.string.home_pair_now),
                        tone = ObsidianButtonTone.Accent,
                        height = 34.dp,
                        onClick = onPairClick,
                    )
                }
                isConnected || isConnecting -> {
                    ObsidianButton(
                        text = stringResource(R.string.home_disconnect),
                        tone = ObsidianButtonTone.Danger,
                        height = 34.dp,
                        leadingIcon = {
                            Icon(
                                Icons.Rounded.PowerSettingsNew,
                                contentDescription = null,
                                modifier = Modifier.size(15.dp),
                            )
                        },
                        onClick = onDisconnectClick,
                    )
                }
                else -> {
                    ObsidianButton(
                        text = stringResource(R.string.home_connect),
                        tone = ObsidianButtonTone.Primary,
                        height = 34.dp,
                        leadingIcon = {
                            Icon(
                                Icons.Rounded.Wifi,
                                contentDescription = null,
                                modifier = Modifier.size(15.dp),
                            )
                        },
                        onClick = onConnectClick,
                    )
                }
            }
        }
    }
}

@Composable
private fun QuickActionCard(
    title: String,
    subtitle: String,
    icon: ImageVector,
    accent: Color,
    accentBg: Color,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = pulseColors()
    ObsidianCard(
        modifier = modifier,
        contentPadding = PaddingValues(14.dp),
        onClick = if (enabled) onClick else null,
    ) {
        Box(
            modifier = Modifier
                .size(34.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(if (enabled) accentBg else colors.elevated)
                .border(
                    1.dp,
                    if (enabled) accent.copy(alpha = 0.35f) else colors.border,
                    RoundedCornerShape(9.dp),
                ),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = if (enabled) icon else Icons.Rounded.WifiOff,
                contentDescription = null,
                tint = if (enabled) accent else colors.textMuted,
                modifier = Modifier.size(18.dp),
            )
        }
        Spacer(modifier = Modifier.height(10.dp))
        Text(
            text = title,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            style = MaterialTheme.typography.titleMedium.copy(
                color = if (enabled) colors.textPrimary else colors.textMuted,
            ),
        )
        Spacer(modifier = Modifier.height(2.dp))
        Text(
            text = subtitle,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            style = MaterialTheme.typography.bodyMedium.copy(
                fontSize = 12.sp,
                color = colors.textSecondary,
            ),
        )
    }
}

@Composable
private fun TelemetryStatBox(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
) {
    val colors = pulseColors()
    val mono = monoTextStyle()
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(colors.elevated)
            .border(1.dp, colors.border, RoundedCornerShape(10.dp))
            .padding(horizontal = 10.dp, vertical = 9.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(
            text = value,
            style = mono.copy(
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold,
                color = colors.textPrimary,
            ),
        )
        Text(
            text = label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            style = MaterialTheme.typography.labelSmall.copy(color = colors.textMuted),
        )
    }
}
