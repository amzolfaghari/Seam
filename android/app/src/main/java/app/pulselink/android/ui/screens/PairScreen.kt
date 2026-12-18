package app.pulselink.android.ui.screens

import android.Manifest
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Bluetooth
import androidx.compose.material.icons.rounded.Computer
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material.icons.rounded.Radar
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Usb
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import app.pulselink.android.R
import app.pulselink.android.data.PairedDesktop
import app.pulselink.android.data.ProtocolConstants
import app.pulselink.android.data.PulseJson
import app.pulselink.android.data.QrPairingPayload
import app.pulselink.android.data.TransportMode
import app.pulselink.android.data.UserSettings
import app.pulselink.android.network.BluetoothTransportManager
import app.pulselink.android.network.BondedBtDevice
import app.pulselink.android.network.DiscoveredDesktop
import app.pulselink.android.ui.components.ObsidianButton
import app.pulselink.android.ui.components.ObsidianButtonTone
import app.pulselink.android.ui.components.ObsidianCard
import app.pulselink.android.ui.components.ObsidianTextField
import app.pulselink.android.ui.components.QrScannerCard
import app.pulselink.android.ui.components.SectionLabel
import app.pulselink.android.ui.components.StatusPill
import app.pulselink.android.ui.theme.monoTextStyle
import app.pulselink.android.ui.theme.pulseColors

@Composable
fun PairScreen(
    settings: UserSettings?,
    discoveredDesktops: List<DiscoveredDesktop>,
    isScanningMdns: Boolean,
    openScannerInitially: Boolean,
    onConsumeOpenScanner: () -> Unit,
    onStartMdns: () -> Unit,
    onStopMdns: () -> Unit,
    onSelectConnectionMode: (TransportMode) -> Unit,
    onPairAndConnect: (PairedDesktop) -> Unit,
    onConnectBluetoothDevice: (address: String, name: String, token: String, port: Int) -> Unit,
    onShowMessage: (String) -> Unit,
) {
    val context = LocalContext.current
    val colors = pulseColors()
    val mono = monoTextStyle()
    val mode = settings?.connectionMode ?: TransportMode.AUTO

    var host by remember(settings?.pairedDesktop?.host) {
        mutableStateOf(settings?.pairedDesktop?.host.orEmpty())
    }
    var port by remember(settings?.pairedDesktop?.port) {
        mutableStateOf((settings?.pairedDesktop?.port ?: ProtocolConstants.DEFAULT_PORT).toString())
    }
    var token by remember(settings?.pairedDesktop?.token) {
        mutableStateOf(settings?.pairedDesktop?.token.orEmpty())
    }
    var desktopName by remember(settings?.pairedDesktop?.desktopName) {
        mutableStateOf(settings?.pairedDesktop?.desktopName ?: context.getString(R.string.home_default_pc_name))
    }
    var desktopId by remember(settings?.pairedDesktop?.desktopId) {
        mutableStateOf(settings?.pairedDesktop?.desktopId.orEmpty())
    }
    var btAddress by remember(settings?.pairedBtAddress, settings?.pairedDesktop?.btAddress) {
        mutableStateOf(settings?.pairedBtAddress ?: settings?.pairedDesktop?.btAddress)
    }

    var maskToken by remember { mutableStateOf(true) }
    var scannerActive by remember { mutableStateOf(false) }
    var hasCameraPerm by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED,
        )
    }

    var hasBtPerm by remember { mutableStateOf(BluetoothTransportManager.hasConnectPermission(context)) }
    var btEnabled by remember { mutableStateOf(BluetoothTransportManager.isBluetoothEnabled(context)) }
    var bondedDevices by remember { mutableStateOf<List<BondedBtDevice>>(emptyList()) }

    fun refreshBluetoothState() {
        hasBtPerm = BluetoothTransportManager.hasConnectPermission(context)
        btEnabled = BluetoothTransportManager.isBluetoothEnabled(context)
        bondedDevices = BluetoothTransportManager.listBondedDevices(context)
    }

    LaunchedEffect(hasBtPerm, mode) {
        refreshBluetoothState()
    }

    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        refreshBluetoothState()
    }

    val cameraLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        hasCameraPerm = granted
        if (granted) {
            scannerActive = true
        } else {
            onShowMessage(context.getString(R.string.pair_qr_camera_needed))
        }
    }

    val bluetoothPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) {
        refreshBluetoothState()
    }

    LaunchedEffect(openScannerInitially) {
        if (openScannerInitially) {
            onConsumeOpenScanner()
            if (hasCameraPerm) {
                scannerActive = true
            } else {
                cameraLauncher.launch(Manifest.permission.CAMERA)
            }
        }
    }

    DisposableEffect(mode) {
        if (mode == TransportMode.AUTO || mode == TransportMode.WIFI) {
            onStartMdns()
        } else {
            onStopMdns()
        }
        onDispose { onStopMdns() }
    }

    fun handleQrPayload(raw: String) {
        try {
            val trimmed = raw.trim()
            val qr = if (trimmed.startsWith("seam://", ignoreCase = true) ||
                trimmed.startsWith("pulselink://", ignoreCase = true)
            ) {
                val uri = android.net.Uri.parse(trimmed)
                val qPl = uri.getQueryParameter("pl")?.toIntOrNull() ?: ProtocolConstants.PROTOCOL_VERSION
                val qHost = uri.getQueryParameter("host").orEmpty()
                val qAlt = uri.getQueryParameter("alt")
                    ?.split(",")
                    ?.map { it.trim() }
                    ?.filter { it.isNotEmpty() }
                    ?: emptyList()
                val qPort = uri.getQueryParameter("port")?.toIntOrNull() ?: ProtocolConstants.DEFAULT_PORT
                val qToken = uri.getQueryParameter("token").orEmpty()
                val qName = uri.getQueryParameter("name")?.takeIf { it.isNotBlank() }
                    ?: context.getString(R.string.home_default_pc_name)
                val qId = uri.getQueryParameter("id").orEmpty()
                val qBt = uri.getQueryParameter("bt")?.takeIf { it.isNotBlank() }
                QrPairingPayload(
                    pl = qPl,
                    host = qHost,
                    alt = qAlt,
                    port = qPort,
                    token = qToken,
                    name = qName,
                    id = qId,
                    bt = qBt,
                )
            } else {
                PulseJson.decodeFromString<QrPairingPayload>(trimmed)
            }
            if (qr.pl != ProtocolConstants.PROTOCOL_VERSION || qr.token.isBlank()) {
                onShowMessage(context.getString(R.string.pair_qr_invalid))
                return
            }
            scannerActive = false
            val bt = qr.bt?.trim()?.takeIf { it.isNotEmpty() }
            onPairAndConnect(
                PairedDesktop(
                    host = qr.host.ifBlank { "127.0.0.1" },
                    altHosts = qr.alt,
                    port = qr.port,
                    token = qr.token,
                    desktopName = qr.name,
                    desktopId = qr.id,
                    btAddress = bt,
                    btName = qr.name,
                ),
            )
        } catch (_: Throwable) {
            onShowMessage(context.getString(R.string.pair_qr_invalid))
        }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // 0. Unified Connection Mode Selector with 4 distinct accents
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionLabel(stringResource(R.string.pair_mode_title))
                ObsidianCard {
                    Text(
                        text = stringResource(R.string.pair_mode_desc),
                        style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                    )
                    Spacer(modifier = Modifier.height(12.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(colors.elevated)
                            .border(1.dp, colors.border, RoundedCornerShape(10.dp))
                            .padding(4.dp),
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        TransportMode.entries.forEach { opt ->
                            val selected = mode == opt
                            val (tint, bgTint) = colors.accentFor(opt)
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (selected) bgTint else Color.Transparent)
                                    .then(
                                        if (selected) {
                                            Modifier.border(
                                                1.dp,
                                                tint.copy(alpha = 0.45f),
                                                RoundedCornerShape(8.dp),
                                            )
                                        } else {
                                            Modifier
                                        },
                                    )
                                    .clickable { onSelectConnectionMode(opt) }
                                    .padding(vertical = 9.dp),
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(
                                    text = stringResource(opt.labelRes()),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    style = MaterialTheme.typography.labelMedium.copy(
                                        fontSize = 12.sp,
                                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                        color = if (selected) tint else colors.textSecondary,
                                    ),
                                )
                            }
                        }
                    }
                }
            }
        }

        // USB Cable Mode Card
        if (mode == TransportMode.USB) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SectionLabel(stringResource(R.string.pair_usb_title))
                    ObsidianCard(borderColor = colors.usbEmerald.copy(alpha = 0.30f)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(38.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(colors.usbEmeraldSoft)
                                    .border(1.dp, colors.usbEmerald.copy(alpha = 0.35f), RoundedCornerShape(10.dp)),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Usb,
                                    contentDescription = null,
                                    tint = colors.usbEmerald,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = stringResource(R.string.pair_usb_title),
                                    style = MaterialTheme.typography.titleMedium,
                                )
                                Spacer(modifier = Modifier.height(2.dp))
                                Text(
                                    text = stringResource(R.string.pair_usb_desc),
                                    style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(14.dp))

                        val effectiveToken = token.trim()
                        val portNum = port.toIntOrNull() ?: ProtocolConstants.DEFAULT_PORT
                        val ready = effectiveToken.isNotBlank() && portNum in 1..65535

                        if (!ready) {
                            Text(
                                text = stringResource(R.string.pair_usb_pair_first),
                                style = MaterialTheme.typography.bodyMedium.copy(color = colors.amber),
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                        }

                        ObsidianButton(
                            text = stringResource(R.string.pair_usb_connect_now),
                            tone = ObsidianButtonTone.Primary,
                            enabled = ready,
                            modifier = Modifier.fillMaxWidth(),
                            onClick = {
                                onPairAndConnect(
                                    PairedDesktop(
                                        host = host.trim().ifEmpty { "127.0.0.1" },
                                        altHosts = settings?.pairedDesktop?.altHosts.orEmpty(),
                                        port = portNum,
                                        token = effectiveToken,
                                        desktopName = desktopName.ifBlank { context.getString(R.string.home_default_pc_name) },
                                        desktopId = desktopId,
                                        btAddress = btAddress,
                                    ),
                                )
                            },
                        )
                    }
                }
            }
        }

        // Bluetooth Mode Card
        if (mode == TransportMode.BLUETOOTH) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        SectionLabel(stringResource(R.string.pair_bt_title))
                        IconButton(
                            onClick = { refreshBluetoothState() },
                            modifier = Modifier.size(28.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Refresh,
                                contentDescription = stringResource(R.string.pair_bt_refresh),
                                tint = colors.textSecondary,
                                modifier = Modifier.size(17.dp),
                            )
                        }
                    }

                    if (!hasBtPerm) {
                        ObsidianCard(borderColor = colors.amber.copy(alpha = 0.35f)) {
                            Text(
                                text = stringResource(R.string.perm_bluetooth_title),
                                style = MaterialTheme.typography.titleMedium,
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = stringResource(R.string.pair_bt_permission_needed),
                                style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                            )
                            Spacer(modifier = Modifier.height(12.dp))
                            ObsidianButton(
                                text = stringResource(R.string.pair_bt_grant_permission),
                                tone = ObsidianButtonTone.Accent,
                                modifier = Modifier.fillMaxWidth(),
                                onClick = {
                                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                                        bluetoothPermLauncher.launch(
                                            arrayOf(
                                                Manifest.permission.BLUETOOTH_CONNECT,
                                                Manifest.permission.BLUETOOTH_SCAN,
                                            ),
                                        )
                                    }
                                },
                            )
                        }
                    } else if (!btEnabled) {
                        ObsidianCard(borderColor = colors.amber.copy(alpha = 0.35f)) {
                            Text(
                                text = stringResource(R.string.pair_bt_title),
                                style = MaterialTheme.typography.titleMedium,
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = stringResource(R.string.pair_bt_desc),
                                style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                            )
                            Spacer(modifier = Modifier.height(12.dp))
                            ObsidianButton(
                                text = stringResource(R.string.perm_action_enable),
                                tone = ObsidianButtonTone.Secondary,
                                modifier = Modifier.fillMaxWidth(),
                                onClick = {
                                    context.startActivity(
                                        Intent(Settings.ACTION_BLUETOOTH_SETTINGS)
                                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                                    )
                                },
                            )
                        }
                    } else if (bondedDevices.isEmpty()) {
                        ObsidianCard {
                            Text(
                                text = stringResource(R.string.pair_bt_empty),
                                style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                            )
                            Spacer(modifier = Modifier.height(12.dp))
                            ObsidianButton(
                                text = stringResource(R.string.pair_bt_refresh),
                                tone = ObsidianButtonTone.Secondary,
                                modifier = Modifier.fillMaxWidth(),
                                onClick = { refreshBluetoothState() },
                            )
                        }
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            bondedDevices.forEach { dev ->
                                val isSelected = btAddress.equals(dev.address, ignoreCase = true)
                                ObsidianCard(
                                    borderColor = if (isSelected) {
                                        colors.bluetoothBlue.copy(alpha = 0.45f)
                                    } else {
                                        colors.border
                                    },
                                    onClick = {
                                        val effectiveToken = token.trim()
                                        val portNum = port.toIntOrNull() ?: ProtocolConstants.DEFAULT_PORT
                                        if (effectiveToken.isBlank()) {
                                            btAddress = dev.address
                                            desktopName = dev.name
                                            onShowMessage(context.getString(R.string.pair_toast_bt_selected, dev.name))
                                        } else {
                                            btAddress = dev.address
                                            onConnectBluetoothDevice(
                                                dev.address,
                                                dev.name,
                                                effectiveToken,
                                                portNum,
                                            )
                                        }
                                    },
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(36.dp)
                                                .clip(RoundedCornerShape(9.dp))
                                                .background(colors.bluetoothBlueSoft)
                                                .border(
                                                    1.dp,
                                                    colors.bluetoothBlue.copy(alpha = 0.35f),
                                                    RoundedCornerShape(9.dp),
                                                ),
                                            contentAlignment = Alignment.Center,
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Bluetooth,
                                                contentDescription = null,
                                                tint = colors.bluetoothBlue,
                                                modifier = Modifier.size(18.dp),
                                            )
                                        }
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = dev.name,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                                style = MaterialTheme.typography.titleMedium.copy(
                                                    textDirection = TextDirection.Content,
                                                ),
                                            )
                                            Text(
                                                text = dev.address,
                                                style = mono.copy(fontSize = 11.5.sp, color = colors.textSecondary),
                                            )
                                        }
                                        Text(
                                            text = stringResource(
                                                if (isSelected) R.string.pair_bt_selected else R.string.pair_bt_select,
                                            ),
                                            style = MaterialTheme.typography.labelMedium.copy(
                                                color = colors.bluetoothBlue,
                                            ),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // 1. QR Scanner Section
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionLabel(stringResource(R.string.pair_qr_title))
                ObsidianCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.pair_qr_title),
                                style = MaterialTheme.typography.titleMedium,
                            )
                            Spacer(modifier = Modifier.height(2.dp))
                            Text(
                                text = stringResource(R.string.pair_qr_scan_desc),
                                style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                            )
                        }
                        Spacer(modifier = Modifier.width(12.dp))
                        ObsidianButton(
                            text = stringResource(
                                if (scannerActive) R.string.pair_qr_close_scanner else R.string.pair_qr_start_scanner,
                            ),
                            tone = if (scannerActive) ObsidianButtonTone.Secondary else ObsidianButtonTone.Accent,
                            height = 36.dp,
                            leadingIcon = {
                                Icon(
                                    Icons.Rounded.QrCodeScanner,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp),
                                )
                            },
                            onClick = {
                                if (scannerActive) {
                                    scannerActive = false
                                } else if (hasCameraPerm) {
                                    scannerActive = true
                                } else {
                                    cameraLauncher.launch(Manifest.permission.CAMERA)
                                }
                            },
                        )
                    }

                    AnimatedVisibility(visible = scannerActive && hasCameraPerm) {
                        Column {
                            Spacer(modifier = Modifier.height(12.dp))
                            QrScannerCard(
                                onQrScanned = { raw -> handleQrPayload(raw) },
                            )
                        }
                    }
                }
            }
        }

        // 2. Nearby Desktops Discovery (auto-discovery over local Wi-Fi)
        if (mode == TransportMode.AUTO || mode == TransportMode.WIFI) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        SectionLabel(stringResource(R.string.pair_discovery_title))
                        StatusPill(
                            label = stringResource(
                                if (isScanningMdns) R.string.pair_discovery_searching else R.string.status_idle,
                            ),
                            dotColor = if (isScanningMdns) colors.wifiCyan else colors.textMuted,
                            textColor = if (isScanningMdns) colors.wifiCyan else colors.textSecondary,
                        )
                    }

                    if (discoveredDesktops.isEmpty()) {
                        ObsidianCard {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Radar,
                                    contentDescription = null,
                                    tint = colors.wifiCyan,
                                    modifier = Modifier.size(20.dp),
                                )
                                Text(
                                    text = stringResource(
                                        if (isScanningMdns) {
                                            R.string.pair_discovery_scanning_empty
                                        } else {
                                            R.string.pair_discovery_idle_empty
                                        },
                                    ),
                                    style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                                    modifier = Modifier.weight(1f),
                                )
                            }
                            if (!isScanningMdns) {
                                Spacer(modifier = Modifier.height(10.dp))
                                ObsidianButton(
                                    text = stringResource(R.string.pair_discovery_scan),
                                    tone = ObsidianButtonTone.Secondary,
                                    height = 36.dp,
                                    onClick = onStartMdns,
                                )
                            }
                        }
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            discoveredDesktops.forEach { d ->
                                ObsidianCard(
                                    onClick = {
                                        host = d.host
                                        port = d.port.toString()
                                        desktopName = d.desktopName
                                        desktopId = d.desktopId
                                        val saved = settings?.pairedDesktop
                                        if (saved != null &&
                                            saved.desktopId.isNotBlank() &&
                                            saved.desktopId == d.desktopId &&
                                            saved.token.isNotBlank()
                                        ) {
                                            onPairAndConnect(
                                                saved.copy(
                                                    host = d.host,
                                                    port = d.port,
                                                    desktopName = d.desktopName,
                                                ),
                                            )
                                        } else {
                                            onShowMessage("${d.host}:${d.port}")
                                        }
                                    },
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(36.dp)
                                                .clip(RoundedCornerShape(9.dp))
                                                .background(colors.wifiCyanSoft)
                                                .border(
                                                    1.dp,
                                                    colors.wifiCyan.copy(alpha = 0.35f),
                                                    RoundedCornerShape(9.dp),
                                                ),
                                            contentAlignment = Alignment.Center,
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Computer,
                                                contentDescription = null,
                                                tint = colors.wifiCyan,
                                                modifier = Modifier.size(18.dp),
                                            )
                                        }
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = d.desktopName,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                                style = MaterialTheme.typography.titleMedium.copy(
                                                    textDirection = TextDirection.Content,
                                                ),
                                            )
                                            Text(
                                                text = "${d.host}:${d.port} · ${d.os}",
                                                style = mono.copy(fontSize = 11.5.sp, color = colors.textSecondary),
                                            )
                                        }
                                        Text(
                                            text = stringResource(R.string.pair_discovery_prefill),
                                            style = MaterialTheme.typography.labelMedium.copy(
                                                color = colors.wifiCyan,
                                            ),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // 3. Manual Connection Card
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionLabel(stringResource(R.string.pair_manual_title))
                ObsidianCard {
                    ObsidianTextField(
                        value = desktopName,
                        onValueChange = { desktopName = it.take(48) },
                        label = stringResource(R.string.pair_manual_pc_name),
                        placeholder = stringResource(R.string.pair_manual_pc_name_placeholder),
                    )
                    Spacer(modifier = Modifier.height(12.dp))
                    if (mode != TransportMode.BLUETOOTH && mode != TransportMode.USB) {
                        ObsidianTextField(
                            value = host,
                            onValueChange = { host = it },
                            label = stringResource(R.string.pair_manual_host),
                            placeholder = stringResource(R.string.pair_manual_host_placeholder),
                            monospace = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                        )
                        Spacer(modifier = Modifier.height(12.dp))
                    }
                    if (mode != TransportMode.BLUETOOTH) {
                        ObsidianTextField(
                            value = port,
                            onValueChange = { port = it.filter { ch -> ch.isDigit() }.take(5) },
                            label = stringResource(R.string.pair_manual_port),
                            placeholder = ProtocolConstants.DEFAULT_PORT.toString(),
                            monospace = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        )
                        Spacer(modifier = Modifier.height(12.dp))
                    }
                    ObsidianTextField(
                        value = token,
                        onValueChange = { token = it.trim() },
                        label = stringResource(R.string.pair_manual_token),
                        placeholder = stringResource(R.string.pair_manual_token_placeholder),
                        monospace = true,
                        visualTransformation = if (maskToken) {
                            PasswordVisualTransformation()
                        } else {
                            VisualTransformation.None
                        },
                        trailing = {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                IconButton(
                                    onClick = { maskToken = !maskToken },
                                    modifier = Modifier.size(28.dp),
                                ) {
                                    Icon(
                                        imageVector = if (maskToken) Icons.Rounded.Visibility else Icons.Rounded.VisibilityOff,
                                        contentDescription = null,
                                        tint = colors.textSecondary,
                                        modifier = Modifier.size(16.dp),
                                    )
                                }
                                IconButton(
                                    onClick = {
                                        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                                        val pasted = cm?.primaryClip?.getItemAt(0)?.coerceToText(context)?.toString()?.trim()
                                        if (!pasted.isNullOrEmpty()) {
                                            token = pasted
                                        }
                                    },
                                    modifier = Modifier.size(28.dp),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.ContentPaste,
                                        contentDescription = null,
                                        tint = colors.textSecondary,
                                        modifier = Modifier.size(16.dp),
                                    )
                                }
                            }
                        },
                    )

                    Spacer(modifier = Modifier.height(16.dp))

                    val portNum = port.toIntOrNull() ?: ProtocolConstants.DEFAULT_PORT
                    val canSubmit = token.isNotBlank() &&
                        portNum in 1..65535 &&
                        when (mode) {
                            TransportMode.USB -> true
                            TransportMode.BLUETOOTH -> !btAddress.isNullOrBlank()
                            else -> host.isNotBlank()
                        }

                    ObsidianButton(
                        text = stringResource(R.string.pair_manual_save_connect),
                        tone = ObsidianButtonTone.Primary,
                        enabled = canSubmit,
                        modifier = Modifier.fillMaxWidth(),
                        onClick = {
                            onPairAndConnect(
                                PairedDesktop(
                                    host = host.trim().ifEmpty { "127.0.0.1" },
                                    altHosts = settings?.pairedDesktop?.altHosts.orEmpty(),
                                    port = portNum,
                                    token = token.trim(),
                                    desktopName = desktopName.trim().ifBlank {
                                        context.getString(R.string.home_default_pc_name)
                                    },
                                    desktopId = desktopId,
                                    btAddress = btAddress,
                                    btName = desktopName.trim().ifBlank { null },
                                ),
                            )
                        },
                    )
                }
            }
        }
    }
}
