package app.pulselink.android.ui.screens

import android.app.StatusBarManager
import android.content.ComponentName
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.drawable.Icon
import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.FilterList
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material.icons.rounded.Widgets
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import app.pulselink.android.BuildConfig
import app.pulselink.android.R
import app.pulselink.android.data.AppLanguage
import app.pulselink.android.data.AppThemeMode
import app.pulselink.android.data.UserSettings
import app.pulselink.android.service.PulseClipboardTileService
import app.pulselink.android.ui.components.ObsidianButton
import app.pulselink.android.ui.components.ObsidianButtonTone
import app.pulselink.android.ui.components.ObsidianCard
import app.pulselink.android.ui.components.ObsidianSwitch
import app.pulselink.android.ui.components.ObsidianTextField
import app.pulselink.android.ui.components.SectionLabel
import app.pulselink.android.ui.components.SegmentedSelector
import app.pulselink.android.ui.components.StatusPill
import app.pulselink.android.ui.theme.monoTextStyle
import app.pulselink.android.ui.theme.pulseColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private data class InstalledAppEntry(
    val packageName: String,
    val label: String,
    val isSystem: Boolean,
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(
    settings: UserSettings?,
    permissionSnapshot: PermissionSnapshot,
    onOpenPermissions: () -> Unit,
    onSelectThemeMode: (AppThemeMode) -> Unit,
    onSelectLanguage: (AppLanguage) -> Unit,
    onSaveDeviceName: (String) -> Unit,
    onToggleAutoReconnect: (Boolean) -> Unit,
    onToggleNotificationSync: (Boolean) -> Unit,
    onToggleExcludeSystemApps: (Boolean) -> Unit,
    onTogglePackageExcluded: (String, Boolean) -> Unit,
    onToggleClipboardSync: (Boolean) -> Unit,
    onUnpairDesktop: () -> Unit,
    onShowMessage: (String) -> Unit,
) {
    val context = LocalContext.current
    val colors = pulseColors()
    val mono = monoTextStyle()
    var deviceName by remember(settings?.deviceName) {
        mutableStateOf(settings?.deviceName ?: Build.MODEL.orEmpty())
    }
    var showAppFilterSheet by remember { mutableStateOf(false) }
    var showUnpairDialog by remember { mutableStateOf(false) }

    val themeMode = settings?.themeMode ?: AppThemeMode.DARK
    val language = settings?.language ?: AppLanguage.EN

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // 1. Appearance & Language
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionLabel(stringResource(R.string.settings_appearance_section))
                ObsidianCard {
                    Text(
                        text = stringResource(R.string.settings_theme_label),
                        style = MaterialTheme.typography.titleMedium,
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    SegmentedSelector(
                        options = listOf(
                            AppThemeMode.DARK to stringResource(R.string.settings_theme_dark),
                            AppThemeMode.LIGHT to stringResource(R.string.settings_theme_light),
                            AppThemeMode.SYSTEM to stringResource(R.string.settings_theme_system),
                        ),
                        selected = themeMode,
                        onSelect = onSelectThemeMode,
                    )

                    Spacer(modifier = Modifier.height(14.dp))

                    Text(
                        text = stringResource(R.string.settings_language_label),
                        style = MaterialTheme.typography.titleMedium,
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    SegmentedSelector(
                        options = listOf(
                            AppLanguage.EN to stringResource(R.string.settings_language_en),
                            AppLanguage.FA to stringResource(R.string.settings_language_fa),
                        ),
                        selected = language,
                        onSelect = onSelectLanguage,
                    )
                }
            }
        }

        // 2. System Permissions Row
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionLabel(stringResource(R.string.settings_permissions_section))
                ObsidianCard(onClick = onOpenPermissions) {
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
                            val allGranted = permissionSnapshot.grantedCount == permissionSnapshot.totalCount
                            Icon(
                                imageVector = Icons.Rounded.VerifiedUser,
                                contentDescription = null,
                                tint = if (allGranted) colors.emerald else colors.amber,
                                modifier = Modifier.size(20.dp),
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = stringResource(R.string.settings_permissions_title),
                                    style = MaterialTheme.typography.titleMedium,
                                )
                                Text(
                                    text = stringResource(R.string.settings_permissions_desc),
                                    style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                                )
                            }
                        }

                        Spacer(modifier = Modifier.width(8.dp))

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            val allGranted = permissionSnapshot.grantedCount == permissionSnapshot.totalCount
                            StatusPill(
                                label = stringResource(
                                    R.string.settings_permissions_count,
                                    permissionSnapshot.grantedCount,
                                    permissionSnapshot.totalCount,
                                ),
                                dotColor = if (allGranted) colors.emerald else colors.amber,
                                textColor = if (allGranted) colors.emerald else colors.amber,
                            )
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                                contentDescription = null,
                                tint = colors.textMuted,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                }
            }
        }

        // 3. Device Identity
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionLabel(stringResource(R.string.settings_identity_section))
                ObsidianCard {
                    ObsidianTextField(
                        value = deviceName,
                        onValueChange = { deviceName = it.take(48) },
                        label = stringResource(R.string.settings_device_name),
                        placeholder = Build.MODEL ?: "Android Phone",
                    )
                    if (!settings?.deviceId.isNullOrBlank()) {
                        Spacer(modifier = Modifier.height(10.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = stringResource(R.string.settings_device_id),
                                style = MaterialTheme.typography.labelMedium.copy(color = colors.textMuted),
                            )
                            Text(
                                text = settings?.deviceId.orEmpty(),
                                style = mono.copy(fontSize = 11.5.sp, color = colors.textSecondary),
                            )
                        }
                    }
                    Spacer(modifier = Modifier.height(12.dp))
                    ObsidianButton(
                        text = stringResource(R.string.settings_save),
                        tone = ObsidianButtonTone.Secondary,
                        height = 36.dp,
                        leadingIcon = {
                            Icon(Icons.Rounded.Save, contentDescription = null, modifier = Modifier.size(15.dp))
                        },
                        onClick = { onSaveDeviceName(deviceName) },
                    )
                }
            }
        }

        // 4. Sync & Connectivity
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionLabel(stringResource(R.string.settings_sync_section))
                ObsidianCard(contentPadding = PaddingValues(0.dp)) {
                    SettingsToggleRow(
                        title = stringResource(R.string.settings_auto_reconnect),
                        description = stringResource(R.string.settings_auto_reconnect_desc),
                        checked = settings?.autoReconnect ?: true,
                        onCheckedChange = onToggleAutoReconnect,
                    )
                    HorizontalDivider(color = colors.border)
                    SettingsToggleRow(
                        title = stringResource(R.string.settings_notif_sync),
                        description = stringResource(R.string.settings_notif_sync_desc),
                        checked = settings?.notificationSync ?: true,
                        onCheckedChange = onToggleNotificationSync,
                    )
                    HorizontalDivider(color = colors.border)
                    SettingsToggleRow(
                        title = stringResource(R.string.settings_exclude_sys),
                        description = stringResource(R.string.settings_exclude_sys_desc),
                        checked = settings?.excludeSystemApps ?: true,
                        onCheckedChange = onToggleExcludeSystemApps,
                    )
                    HorizontalDivider(color = colors.border)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { showAppFilterSheet = true }
                            .padding(horizontal = 16.dp, vertical = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        val excludedCount = settings?.excludedPackages?.size ?: 0
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.settings_app_filter),
                                style = MaterialTheme.typography.titleMedium,
                            )
                            Text(
                                text = if (excludedCount == 0) {
                                    stringResource(R.string.settings_app_filter_none)
                                } else {
                                    stringResource(R.string.settings_app_filter_count, excludedCount)
                                },
                                style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                            )
                        }
                        Icon(
                            imageVector = Icons.Rounded.FilterList,
                            contentDescription = stringResource(R.string.settings_choose_apps),
                            tint = colors.indigo,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                    HorizontalDivider(color = colors.border)
                    SettingsToggleRow(
                        title = stringResource(R.string.settings_clipboard_sync),
                        description = stringResource(R.string.settings_clipboard_sync_desc),
                        checked = settings?.clipboardSync ?: true,
                        onCheckedChange = onToggleClipboardSync,
                    )
                }
            }
        }

        // 5. Quick Settings Tile
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionLabel(stringResource(R.string.settings_qs_section))
                ObsidianCard {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Widgets,
                            contentDescription = null,
                            tint = colors.indigo,
                            modifier = Modifier.size(20.dp),
                        )
                        Text(
                            text = stringResource(R.string.settings_qs_section),
                            style = MaterialTheme.typography.titleMedium,
                        )
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = stringResource(R.string.settings_qs_desc),
                        style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                    )
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        Spacer(modifier = Modifier.height(12.dp))
                        ObsidianButton(
                            text = stringResource(R.string.tile_send_clipboard),
                            tone = ObsidianButtonTone.Accent,
                            height = 36.dp,
                            onClick = {
                                val sbm = context.getSystemService(StatusBarManager::class.java)
                                sbm?.requestAddTileService(
                                    ComponentName(context, PulseClipboardTileService::class.java),
                                    context.getString(R.string.tile_send_clipboard),
                                    Icon.createWithResource(context, R.drawable.ic_stat_seam),
                                    ContextCompat.getMainExecutor(context),
                                ) { status ->
                                    if (status == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED ||
                                        status == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED
                                    ) {
                                        onShowMessage(context.getString(R.string.tile_send_clipboard))
                                    }
                                }
                            },
                        )
                    }
                }
            }
        }

        // 6. Pairing & Unpair
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionLabel(stringResource(R.string.settings_pairing_section))
                ObsidianCard(borderColor = colors.rose.copy(alpha = 0.24f)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.settings_unpair_btn),
                                style = MaterialTheme.typography.titleMedium,
                            )
                            Text(
                                text = settings?.pairedDesktop?.let {
                                    stringResource(R.string.settings_paired_to, it.desktopName, it.host)
                                } ?: stringResource(R.string.settings_no_pc_paired),
                                style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                            )
                        }
                        Spacer(modifier = Modifier.width(10.dp))
                        ObsidianButton(
                            text = stringResource(R.string.settings_unpair_confirm),
                            tone = ObsidianButtonTone.Danger,
                            enabled = settings?.pairedDesktop != null,
                            height = 34.dp,
                            leadingIcon = {
                                Icon(
                                    Icons.Rounded.DeleteOutline,
                                    contentDescription = null,
                                    modifier = Modifier.size(15.dp),
                                )
                            },
                            onClick = { showUnpairDialog = true },
                        )
                    }
                }
            }
        }

        // 7. Clean Version Footer
        item {
            Text(
                text = stringResource(R.string.app_version_label, BuildConfig.VERSION_NAME),
                textAlign = TextAlign.Center,
                style = MaterialTheme.typography.labelMedium.copy(color = colors.textMuted),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp),
            )
        }
    }

    if (showUnpairDialog) {
        AlertDialog(
            onDismissRequest = { showUnpairDialog = false },
            containerColor = colors.elevated,
            titleContentColor = colors.textPrimary,
            textContentColor = colors.textSecondary,
            title = { Text(stringResource(R.string.settings_unpair_dialog_title)) },
            text = { Text(stringResource(R.string.settings_unpair_dialog_body)) },
            confirmButton = {
                TextButton(
                    onClick = {
                        showUnpairDialog = false
                        onUnpairDesktop()
                    },
                ) {
                    Text(stringResource(R.string.settings_unpair_confirm), color = colors.rose)
                }
            },
            dismissButton = {
                TextButton(onClick = { showUnpairDialog = false }) {
                    Text(stringResource(R.string.settings_cancel), color = colors.textSecondary)
                }
            },
        )
    }

    if (showAppFilterSheet) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        var query by remember { mutableStateOf("") }
        var installedApps by remember { mutableStateOf<List<InstalledAppEntry>>(emptyList()) }
        var loading by remember { mutableStateOf(true) }
        val excluded = settings?.excludedPackages ?: emptySet()

        LaunchedEffect(Unit) {
            installedApps = withContext(Dispatchers.IO) {
                val pm = context.packageManager
                val intent = android.content.Intent(android.content.Intent.ACTION_MAIN).apply {
                    addCategory(android.content.Intent.CATEGORY_LAUNCHER)
                }
                val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    pm.queryIntentActivities(intent, PackageManager.ResolveInfoFlags.of(0))
                } else {
                    @Suppress("DEPRECATION")
                    pm.queryIntentActivities(intent, 0)
                }
                resolved
                    .mapNotNull { ri ->
                        val pkg = ri.activityInfo?.packageName ?: return@mapNotNull null
                        if (pkg == context.packageName) return@mapNotNull null
                        val label = ri.loadLabel(pm).toString().ifBlank { pkg }
                        val isSys = (ri.activityInfo.applicationInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0
                        InstalledAppEntry(pkg, label, isSys)
                    }
                    .distinctBy { it.packageName }
                    .sortedBy { it.label.lowercase() }
            }
            loading = false
        }

        ModalBottomSheet(
            onDismissRequest = { showAppFilterSheet = false },
            sheetState = sheetState,
            containerColor = colors.surface,
            contentColor = colors.textPrimary,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .padding(bottom = 24.dp),
            ) {
                Text(
                    text = stringResource(R.string.settings_filter_sheet_title),
                    style = MaterialTheme.typography.titleLarge,
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = stringResource(R.string.settings_filter_sheet_desc),
                    style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                )
                Spacer(modifier = Modifier.height(12.dp))
                ObsidianTextField(
                    value = query,
                    onValueChange = { query = it },
                    label = stringResource(R.string.settings_app_filter),
                    placeholder = "WhatsApp, Telegram…",
                )
                Spacer(modifier = Modifier.height(12.dp))

                if (loading) {
                    Text(
                        text = stringResource(R.string.settings_filter_loading),
                        style = MaterialTheme.typography.bodyMedium.copy(color = colors.textMuted),
                        modifier = Modifier.padding(vertical = 16.dp),
                    )
                } else {
                    val filtered = remember(installedApps, query) {
                        val q = query.trim().lowercase()
                        if (q.isEmpty()) installedApps
                        else installedApps.filter {
                            it.label.lowercase().contains(q) || it.packageName.lowercase().contains(q)
                        }
                    }

                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = 420.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(colors.canvas)
                            .border(1.dp, colors.border, RoundedCornerShape(12.dp)),
                    ) {
                        items(filtered, key = { it.packageName }) { app ->
                            val isSynced = app.packageName !in excluded
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 14.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = app.label,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        style = MaterialTheme.typography.titleMedium.copy(
                                            textDirection = TextDirection.Content,
                                        ),
                                    )
                                    Text(
                                        text = app.packageName,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        style = mono.copy(fontSize = 11.sp, color = colors.textMuted),
                                    )
                                }
                                Spacer(modifier = Modifier.width(8.dp))
                                ObsidianSwitch(
                                    checked = isSynced,
                                    onCheckedChange = { syncEnabled ->
                                        onTogglePackageExcluded(app.packageName, !syncEnabled)
                                    },
                                )
                            }
                            HorizontalDivider(color = colors.border)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SettingsToggleRow(
    title: String,
    description: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
) {
    val colors = pulseColors()
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 13.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(text = title, style = MaterialTheme.typography.titleMedium)
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = description,
                style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
            )
        }
        Spacer(modifier = Modifier.width(12.dp))
        ObsidianSwitch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
