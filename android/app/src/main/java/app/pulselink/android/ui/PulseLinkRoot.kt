package app.pulselink.android.ui

import android.content.Intent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.FolderCopy
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import app.pulselink.android.PulseLinkApp
import app.pulselink.android.R
import app.pulselink.android.data.ActiveTransport
import app.pulselink.android.data.PairedDesktop
import app.pulselink.android.data.TransportMode
import app.pulselink.android.network.ConnectionState
import app.pulselink.android.service.MobileTransferStatus
import app.pulselink.android.service.PulseLinkService
import app.pulselink.android.ui.components.SeamLogo
import app.pulselink.android.ui.components.StatusPill
import app.pulselink.android.ui.screens.FilesScreen
import app.pulselink.android.ui.screens.HomeScreen
import app.pulselink.android.ui.screens.PairScreen
import app.pulselink.android.ui.screens.PermissionsManageScreen
import app.pulselink.android.ui.screens.PermissionsOnboardingScreen
import app.pulselink.android.ui.screens.SettingsScreen
import app.pulselink.android.ui.screens.readPermissionSnapshot
import app.pulselink.android.ui.theme.pulseColors
import kotlinx.coroutines.launch

enum class PulseTab(@StringRes val labelRes: Int, val icon: ImageVector) {
    Home(R.string.tab_home, Icons.Rounded.Home),
    Pair(R.string.tab_pair, Icons.Rounded.QrCode2),
    Files(R.string.tab_files, Icons.Rounded.FolderCopy),
    Settings(R.string.tab_settings, Icons.Rounded.Settings),
}

@Composable
fun PulseLinkRoot(app: PulseLinkApp) {
    val context = LocalContext.current
    val colors = pulseColors()
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }

    val connectionState by app.engine.connectionState.collectAsState()
    val telemetry by app.engine.telemetry.collectAsState()
    val transfers by app.fileTransferManager.transfers.collectAsState()
    val eventLog by app.engine.eventLog.collectAsState()
    val settings by app.engine.settingsSnapshot.collectAsState()
    val discoveredDesktops by app.mdnsDiscovery.discovered.collectAsState()
    val isScanningMdns by app.mdnsDiscovery.isScanning.collectAsState()

    var currentTab by remember { mutableStateOf(PulseTab.Home) }
    var openScannerOnPair by remember { mutableStateOf(false) }
    var showPermissionsFromSettings by remember { mutableStateOf(false) }
    var onboardingDismissedThisSession by remember { mutableStateOf(false) }
    var permSnap by remember { mutableStateOf(readPermissionSnapshot(context)) }

    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        permSnap = readPermissionSnapshot(context)
    }

    fun showMessage(msg: String) {
        scope.launch {
            snackbarHostState.currentSnackbarData?.dismiss()
            snackbarHostState.showSnackbar(msg)
        }
    }

    val filePickerLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenMultipleDocuments(),
    ) { uris ->
        if (uris.isNotEmpty()) {
            uris.forEach { uri ->
                runCatching {
                    context.contentResolver.takePersistableUriPermission(
                        uri,
                        Intent.FLAG_GRANT_READ_URI_PERMISSION,
                    )
                }
            }
            app.fileTransferManager.enqueueUploads(uris)
            showMessage(context.getString(R.string.snackbar_sending_files, uris.size))
        }
    }

    fun selectConnectionMode(mode: TransportMode) {
        val hasCreds = settings?.pairedDesktop?.isConfigured == true
        app.engine.switchConnectionMode(mode)
        if (hasCreds) {
            PulseLinkService.startAndConnect(context)
        }
        val modeLabel = context.getString(mode.labelRes())
        showMessage(context.getString(R.string.mode_short, modeLabel))
    }

    val loadedSettings = settings
    if (loadedSettings == null) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(colors.canvas),
        )
        return
    }

    val needsOnboarding = !onboardingDismissedThisSession && !loadedSettings.onboardingCompleted
    if (needsOnboarding) {
        PermissionsOnboardingScreen(
            onContinue = {
                onboardingDismissedThisSession = true
                scope.launch { app.preferences.setOnboardingCompleted(true) }
            },
            onSkip = {
                onboardingDismissedThisSession = true
                scope.launch { app.preferences.setOnboardingCompleted(true) }
            },
            onPermissionsUpdated = { permSnap = it },
        )
        return
    }

    val activeTransferCount = transfers.count {
        it.status == MobileTransferStatus.QUEUED || it.status == MobileTransferStatus.TRANSFERRING
    }

    Scaffold(
        containerColor = colors.canvas,
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        snackbarHost = {
            SnackbarHost(hostState = snackbarHostState) { data ->
                Snackbar(
                    snackbarData = data,
                    containerColor = colors.elevated,
                    contentColor = colors.textPrimary,
                    shape = RoundedCornerShape(10.dp),
                )
            }
        },
        topBar = {
            PulseTopBar(
                connectionState = connectionState,
                onStatusClick = {
                    showPermissionsFromSettings = false
                    currentTab = PulseTab.Pair
                },
            )
        },
        bottomBar = {
            PulseBottomBar(
                currentTab = currentTab,
                activeTransferCount = activeTransferCount,
                permissionsWarning = !permSnap.notificationAccess,
                onSelect = {
                    showPermissionsFromSettings = false
                    currentTab = it
                },
            )
        },
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .background(colors.canvas),
        ) {
            when {
                currentTab == PulseTab.Settings && showPermissionsFromSettings -> {
                    PermissionsManageScreen(
                        onBack = { showPermissionsFromSettings = false },
                        onPermissionsUpdated = { permSnap = it },
                    )
                }

                currentTab == PulseTab.Home -> HomeScreen(
                    connectionState = connectionState,
                    telemetry = telemetry,
                    settings = loadedSettings,
                    eventLog = eventLog,
                    onConnectClick = { PulseLinkService.startAndConnect(context) },
                    onDisconnectClick = {
                        app.engine.disconnect(manual = true)
                        PulseLinkService.stop(context)
                    },
                    onSelectConnectionMode = ::selectConnectionMode,
                    onSendClipboardClick = {
                        val res = app.clipboardManager.pushCurrentClipboard(force = true, autoCopy = false)
                        if (res.isSuccess) {
                            showMessage(context.getString(R.string.toast_clipboard_sent))
                        } else {
                            val err = res.exceptionOrNull()?.message.orEmpty()
                            showMessage(
                                if (err.contains("empty", ignoreCase = true)) {
                                    context.getString(R.string.toast_clipboard_empty)
                                } else if (!app.engine.isConnected()) {
                                    context.getString(R.string.toast_connect_first)
                                } else {
                                    context.getString(R.string.toast_failed_send_clipboard, err)
                                },
                            )
                        }
                    },
                    onOpenQrPairClick = {
                        openScannerOnPair = true
                        currentTab = PulseTab.Pair
                    },
                    onClearLogClick = { app.engine.clearEventLog() },
                )

                currentTab == PulseTab.Pair -> PairScreen(
                    settings = loadedSettings,
                    discoveredDesktops = discoveredDesktops,
                    isScanningMdns = isScanningMdns,
                    openScannerInitially = openScannerOnPair,
                    onConsumeOpenScanner = { openScannerOnPair = false },
                    onStartMdns = { app.mdnsDiscovery.startDiscovery() },
                    onStopMdns = { app.mdnsDiscovery.stopDiscovery() },
                    onSelectConnectionMode = ::selectConnectionMode,
                    onPairAndConnect = { desktop ->
                        scope.launch {
                            app.preferences.savePairedDesktop(desktop)
                            PulseLinkService.startAndConnect(context)
                            currentTab = PulseTab.Home
                            showMessage(context.getString(R.string.pair_toast_paired_with, desktop.desktopName))
                        }
                    },
                    onConnectBluetoothDevice = { address, name, tok, portNum ->
                        scope.launch {
                            val prev = loadedSettings.pairedDesktop
                            app.preferences.savePairedBluetoothDevice(address, name)
                            app.preferences.savePairedDesktop(
                                PairedDesktop(
                                    host = prev?.host ?: "127.0.0.1",
                                    altHosts = prev?.altHosts.orEmpty(),
                                    port = portNum,
                                    token = tok,
                                    desktopName = name.ifBlank {
                                        prev?.desktopName ?: context.getString(R.string.home_default_pc_name)
                                    },
                                    desktopId = prev?.desktopId.orEmpty(),
                                    btAddress = address,
                                    btName = name,
                                ),
                            )
                            app.engine.switchConnectionMode(TransportMode.BLUETOOTH)
                            PulseLinkService.startAndConnect(context)
                            currentTab = PulseTab.Home
                            showMessage(context.getString(R.string.pair_toast_paired_with, name))
                        }
                    },
                    onShowMessage = ::showMessage,
                )

                currentTab == PulseTab.Files -> FilesScreen(
                    connectionState = connectionState,
                    transfers = transfers,
                    onPickFilesClick = {
                        val conn = connectionState
                        if (conn is ConnectionState.Connected && conn.transport == ActiveTransport.BLUETOOTH) {
                            showMessage(context.getString(R.string.snackbar_bt_files_unsupported))
                        } else if (!app.engine.isConnected()) {
                            showMessage(context.getString(R.string.snackbar_connect_before_files))
                        } else {
                            filePickerLauncher.launch(arrayOf("*/*"))
                        }
                    },
                    onCancelTransfer = { id ->
                        app.fileTransferManager.cancelTransfer(id, notifyPeer = true)
                    },
                    onClearCompleted = {
                        app.fileTransferManager.clearCompleted()
                    },
                    onGoToPairClick = {
                        currentTab = PulseTab.Pair
                    },
                    onShowMessage = ::showMessage,
                )

                currentTab == PulseTab.Settings -> SettingsScreen(
                    settings = loadedSettings,
                    permissionSnapshot = permSnap,
                    onOpenPermissions = { showPermissionsFromSettings = true },
                    onSelectThemeMode = { theme ->
                        scope.launch { app.preferences.setThemeMode(theme) }
                    },
                    onSelectLanguage = { lang ->
                        scope.launch { app.preferences.setLanguage(lang) }
                    },
                    onSaveDeviceName = { name ->
                        scope.launch {
                            app.preferences.updateDeviceName(name)
                            showMessage(context.getString(R.string.settings_device_name_saved))
                        }
                    },
                    onToggleAutoReconnect = { enabled ->
                        scope.launch { app.preferences.setAutoReconnect(enabled) }
                    },
                    onToggleNotificationSync = { enabled ->
                        scope.launch { app.preferences.setNotificationSync(enabled) }
                    },
                    onToggleExcludeSystemApps = { enabled ->
                        scope.launch { app.preferences.setExcludeSystemApps(enabled) }
                    },
                    onTogglePackageExcluded = { pkg, excluded ->
                        scope.launch { app.preferences.togglePackageExcluded(pkg, excluded) }
                    },
                    onToggleClipboardSync = { enabled ->
                        scope.launch { app.preferences.setClipboardSync(enabled) }
                    },
                    onUnpairDesktop = {
                        scope.launch {
                            app.engine.disconnect(manual = true)
                            PulseLinkService.stop(context)
                            app.preferences.clearPairedDesktop()
                            showMessage(context.getString(R.string.settings_unpaired_toast))
                        }
                    },
                    onShowMessage = ::showMessage,
                )
            }
        }
    }
}

@Composable
private fun PulseTopBar(
    connectionState: ConnectionState,
    onStatusClick: () -> Unit,
) {
    val colors = pulseColors()
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(colors.canvas)
            .statusBarsPadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(54.dp)
                .padding(horizontal = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                SeamLogo(size = 26.dp)
                Text(
                    text = stringResource(R.string.app_name),
                    style = MaterialTheme.typography.titleMedium.copy(
                        fontSize = 16.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.textPrimary,
                    ),
                )
            }

            val (label, dot, textColor) = when (connectionState) {
                is ConnectionState.Connected -> {
                    val (accent, _) = colors.accentFor(connectionState.transport)
                    val via = stringResource(connectionState.transport.labelRes())
                    Triple(
                        "${connectionState.desktopName} · $via",
                        accent,
                        colors.textPrimary,
                    )
                }
                is ConnectionState.Connecting ->
                    Triple(
                        stringResource(R.string.status_connecting),
                        colors.amber,
                        colors.amber,
                    )
                is ConnectionState.AuthError ->
                    Triple(connectionState.reason, colors.rose, colors.rose)
                ConnectionState.Disconnected ->
                    Triple(
                        stringResource(R.string.status_disconnected),
                        colors.textMuted,
                        colors.textSecondary,
                    )
            }
            StatusPill(
                label = label,
                dotColor = dot,
                textColor = textColor,
                onClick = onStatusClick,
            )
        }
        HorizontalDivider(color = colors.border)
    }
}

@Composable
private fun PulseBottomBar(
    currentTab: PulseTab,
    activeTransferCount: Int,
    permissionsWarning: Boolean,
    onSelect: (PulseTab) -> Unit,
) {
    val colors = pulseColors()
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(colors.navBar)
            .navigationBarsPadding(),
    ) {
        HorizontalDivider(color = colors.border)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(62.dp)
                .padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            PulseTab.entries.forEach { tab ->
                val selected = tab == currentTab
                val tabLabel = stringResource(tab.labelRes)
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .clickable { onSelect(tab) }
                        .padding(vertical = 8.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(3.dp),
                    ) {
                        Box {
                            Icon(
                                imageVector = tab.icon,
                                contentDescription = tabLabel,
                                tint = if (selected) colors.indigo else colors.textMuted,
                                modifier = Modifier.size(21.dp),
                            )
                            if (tab == PulseTab.Files && activeTransferCount > 0) {
                                Box(
                                    modifier = Modifier
                                        .align(Alignment.TopEnd)
                                        .size(7.dp)
                                        .clip(CircleShape)
                                        .background(colors.indigo),
                                )
                            } else if (tab == PulseTab.Settings && permissionsWarning) {
                                Box(
                                    modifier = Modifier
                                        .align(Alignment.TopEnd)
                                        .size(7.dp)
                                        .clip(CircleShape)
                                        .background(colors.amber),
                                )
                            }
                        }
                        Text(
                            text = tabLabel,
                            maxLines = 1,
                            style = MaterialTheme.typography.labelMedium.copy(
                                fontSize = 11.sp,
                                color = if (selected) colors.textPrimary else colors.textMuted,
                                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                            ),
                        )
                    }
                }
            }
        }
    }
}
