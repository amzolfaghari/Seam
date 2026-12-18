package app.pulselink.android.ui.screens

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.BatterySaver
import androidx.compose.material.icons.rounded.Bluetooth
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Contacts
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.NotificationsNone
import androidx.compose.material.icons.rounded.Sms
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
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
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import app.pulselink.android.PulseLinkApp
import app.pulselink.android.R
import app.pulselink.android.ui.components.ObsidianButton
import app.pulselink.android.ui.components.ObsidianButtonTone
import app.pulselink.android.ui.components.ObsidianCard
import app.pulselink.android.ui.components.SeamLogo
import app.pulselink.android.ui.components.SectionLabel
import app.pulselink.android.ui.components.StatusPill
import app.pulselink.android.ui.theme.pulseColors

data class PermissionSnapshot(
    val notificationAccess: Boolean,
    val postNotifications: Boolean,
    val unrestrictedBattery: Boolean,
    val cameraAccess: Boolean,
    val bluetoothConnect: Boolean,
    val phoneCallControls: Boolean,
    val callHistory: Boolean,
    val contactsAccess: Boolean,
    val smsMessaging: Boolean,
) {
    val grantedCount: Int
        get() = listOf(
            notificationAccess,
            postNotifications,
            unrestrictedBattery,
            cameraAccess,
            bluetoothConnect,
            phoneCallControls,
            callHistory,
            contactsAccess,
            smsMessaging,
        ).count { it }

    val totalCount: Int
        get() = 9
}

private fun hasPermission(context: Context, permission: String): Boolean =
    ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

fun readPermissionSnapshot(context: Context): PermissionSnapshot {
    val notifListener = NotificationManagerCompat.getEnabledListenerPackages(context)
        .contains(context.packageName)

    val postNotif = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        hasPermission(context, Manifest.permission.POST_NOTIFICATIONS)
    } else {
        true
    }

    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
    val batteryOk = pm?.isIgnoringBatteryOptimizations(context.packageName) ?: true

    val cameraOk = hasPermission(context, Manifest.permission.CAMERA)
    val bluetoothOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        hasPermission(context, Manifest.permission.BLUETOOTH_CONNECT)
    } else {
        true
    }
    val phoneControlsOk = hasPermission(context, Manifest.permission.READ_PHONE_STATE) &&
        hasPermission(context, Manifest.permission.ANSWER_PHONE_CALLS) &&
        hasPermission(context, Manifest.permission.CALL_PHONE)
    val callHistoryOk = hasPermission(context, Manifest.permission.READ_CALL_LOG)
    val contactsOk = hasPermission(context, Manifest.permission.READ_CONTACTS)
    val smsOk = hasPermission(context, Manifest.permission.READ_SMS) &&
        hasPermission(context, Manifest.permission.SEND_SMS) &&
        hasPermission(context, Manifest.permission.RECEIVE_SMS)

    return PermissionSnapshot(
        notificationAccess = notifListener,
        postNotifications = postNotif,
        unrestrictedBattery = batteryOk,
        cameraAccess = cameraOk,
        bluetoothConnect = bluetoothOk,
        phoneCallControls = phoneControlsOk,
        callHistory = callHistoryOk,
        contactsAccess = contactsOk,
        smsMessaging = smsOk,
    )
}

/**
 * Full-screen first-launch onboarding checklist.
 */
@Composable
fun PermissionsOnboardingScreen(
    onContinue: () -> Unit,
    onSkip: () -> Unit,
    onPermissionsUpdated: (PermissionSnapshot) -> Unit,
) {
    val context = LocalContext.current
    val colors = pulseColors()
    var snap by remember { mutableStateOf(readPermissionSnapshot(context)) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        PermissionsChecklistBody(
            snap = snap,
            onSnapChanged = {
                snap = it
                onPermissionsUpdated(it)
            },
            modifier = Modifier.weight(1f),
            header = {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 8.dp, bottom = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        SeamLogo(size = 44.dp)
                        Column {
                            Text(
                                text = stringResource(R.string.perm_onboarding_title),
                                style = MaterialTheme.typography.headlineMedium,
                            )
                            Text(
                                text = stringResource(
                                    R.string.settings_permissions_count,
                                    snap.grantedCount,
                                    snap.totalCount,
                                ),
                                style = MaterialTheme.typography.bodyMedium.copy(
                                    color = if (snap.notificationAccess) colors.emerald else colors.textSecondary,
                                ),
                            )
                        }
                    }
                    Text(
                        text = stringResource(R.string.perm_onboarding_subtitle),
                        style = MaterialTheme.typography.bodyLarge.copy(color = colors.textSecondary),
                    )
                }
            },
        )

        HorizontalDivider(color = colors.border)
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(colors.navBar)
                .padding(horizontal = 16.dp, vertical = 14.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            ObsidianButton(
                text = stringResource(R.string.perm_onboarding_continue),
                tone = ObsidianButtonTone.Primary,
                enabled = true,
                height = 44.dp,
                modifier = Modifier.fillMaxWidth(),
                onClick = onContinue,
            )
            if (!snap.notificationAccess) {
                Text(
                    text = stringResource(R.string.perm_onboarding_enable_notif_hint),
                    style = MaterialTheme.typography.labelMedium.copy(color = colors.textMuted),
                )
            }
            TextButton(onClick = onSkip) {
                Text(
                    text = stringResource(R.string.perm_onboarding_skip),
                    style = MaterialTheme.typography.labelMedium.copy(
                        color = colors.textSecondary,
                        fontSize = 12.5.sp,
                    ),
                )
            }
        }
    }
}

/**
 * Permissions management screen opened from Settings.
 */
@Composable
fun PermissionsManageScreen(
    onBack: () -> Unit,
    onPermissionsUpdated: (PermissionSnapshot) -> Unit,
) {
    val context = LocalContext.current
    val colors = pulseColors()
    var snap by remember { mutableStateOf(readPermissionSnapshot(context)) }

    BackHandler(onBack = onBack)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                        contentDescription = stringResource(R.string.perm_manage_back),
                        tint = colors.textPrimary,
                    )
                }
                Text(
                    text = stringResource(R.string.perm_manage_title),
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                )
            }

            val allGranted = snap.grantedCount == snap.totalCount
            StatusPill(
                label = stringResource(
                    R.string.settings_permissions_count,
                    snap.grantedCount,
                    snap.totalCount,
                ),
                dotColor = if (allGranted) colors.emerald else colors.amber,
                textColor = if (allGranted) colors.emerald else colors.amber,
                modifier = Modifier.padding(end = 8.dp),
            )
        }
        HorizontalDivider(color = colors.border)

        PermissionsChecklistBody(
            snap = snap,
            onSnapChanged = {
                snap = it
                onPermissionsUpdated(it)
            },
            modifier = Modifier.weight(1f),
            header = {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    SectionLabel(stringResource(R.string.perm_section_core))
                    Text(
                        text = stringResource(R.string.perm_manage_subtitle),
                        style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
        )
    }
}

@SuppressLint("BatteryLife")
@Composable
private fun PermissionsChecklistBody(
    snap: PermissionSnapshot,
    onSnapChanged: (PermissionSnapshot) -> Unit,
    modifier: Modifier = Modifier,
    header: @Composable () -> Unit,
) {
    val context = LocalContext.current
    val colors = pulseColors()

    fun refresh() {
        onSnapChanged(readPermissionSnapshot(context))
    }

    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        refresh()
    }

    val postNotifLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { refresh() }

    val cameraLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { refresh() }

    val phoneControlsLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) {
        refresh()
        (context.applicationContext as? PulseLinkApp)?.callSyncManager?.ensureRegistered()
    }

    val callHistoryLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { refresh() }

    val contactsLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { refresh() }

    val smsLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) {
        refresh()
        (context.applicationContext as? PulseLinkApp)?.smsSyncManager?.ensureObserverRegistered()
    }

    val bluetoothLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { refresh() }

    LazyColumn(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.canvas),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            header()
        }

        item {
            val needsRestrictedHint = !snap.notificationAccess && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            PermissionRowCard(
                title = stringResource(R.string.perm_notif_access_title),
                description = stringResource(R.string.perm_notif_access_desc),
                icon = Icons.Rounded.NotificationsActive,
                granted = snap.notificationAccess,
                actionLabel = stringResource(R.string.perm_action_enable),
                onEnable = {
                    context.startActivity(
                        Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                    )
                },
                helperNote = if (needsRestrictedHint) {
                    stringResource(R.string.perm_notif_access_sideload_hint)
                } else {
                    null
                },
                secondaryActionLabel = if (needsRestrictedHint) {
                    stringResource(R.string.perm_action_open_app_info)
                } else {
                    null
                },
                onSecondaryAction = if (needsRestrictedHint) {
                    {
                        val appInfoIntent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                            data = Uri.parse("package:${context.packageName}")
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        context.startActivity(appInfoIntent)
                    }
                } else {
                    null
                },
            )
        }

        item {
            PermissionRowCard(
                title = stringResource(R.string.perm_post_notifs_title),
                description = stringResource(R.string.perm_post_notifs_desc),
                icon = Icons.Rounded.NotificationsNone,
                granted = snap.postNotifications,
                actionLabel = stringResource(R.string.perm_action_allow),
                onEnable = {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        postNotifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    }
                },
            )
        }

        item {
            PermissionRowCard(
                title = stringResource(R.string.perm_battery_title),
                description = stringResource(R.string.perm_battery_desc),
                icon = Icons.Rounded.BatterySaver,
                granted = snap.unrestrictedBattery,
                actionLabel = stringResource(R.string.perm_action_enable),
                onEnable = {
                    val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                        data = Uri.parse("package:${context.packageName}")
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    try {
                        context.startActivity(intent)
                    } catch (_: Throwable) {
                        context.startActivity(
                            Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                        )
                    }
                },
            )
        }

        item {
            PermissionRowCard(
                title = stringResource(R.string.perm_camera_title),
                description = stringResource(R.string.perm_camera_desc),
                icon = Icons.Rounded.CameraAlt,
                granted = snap.cameraAccess,
                actionLabel = stringResource(R.string.perm_action_allow),
                onEnable = {
                    cameraLauncher.launch(Manifest.permission.CAMERA)
                },
            )
        }

        item {
            PermissionRowCard(
                title = stringResource(R.string.perm_bluetooth_title),
                description = stringResource(R.string.perm_bluetooth_desc),
                icon = Icons.Rounded.Bluetooth,
                granted = snap.bluetoothConnect,
                actionLabel = stringResource(R.string.perm_action_allow),
                onEnable = {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        bluetoothLauncher.launch(
                            arrayOf(
                                Manifest.permission.BLUETOOTH_CONNECT,
                                Manifest.permission.BLUETOOTH_SCAN,
                            ),
                        )
                    }
                },
            )
        }

        item {
            Column(
                modifier = Modifier.padding(top = 6.dp),
                verticalArrangement = Arrangement.spacedBy(3.dp),
            ) {
                SectionLabel(stringResource(R.string.perm_section_calls_sms))
            }
        }

        item {
            PermissionRowCard(
                title = stringResource(R.string.perm_calls_title),
                description = stringResource(R.string.perm_calls_desc),
                icon = Icons.Rounded.Call,
                granted = snap.phoneCallControls,
                actionLabel = stringResource(R.string.perm_action_allow),
                onEnable = {
                    phoneControlsLauncher.launch(
                        arrayOf(
                            Manifest.permission.READ_PHONE_STATE,
                            Manifest.permission.ANSWER_PHONE_CALLS,
                            Manifest.permission.CALL_PHONE,
                        ),
                    )
                },
            )
        }

        item {
            PermissionRowCard(
                title = stringResource(R.string.perm_call_log_title),
                description = stringResource(R.string.perm_call_log_desc),
                icon = Icons.Rounded.History,
                granted = snap.callHistory,
                actionLabel = stringResource(R.string.perm_action_allow),
                onEnable = {
                    callHistoryLauncher.launch(Manifest.permission.READ_CALL_LOG)
                },
            )
        }

        item {
            PermissionRowCard(
                title = stringResource(R.string.perm_contacts_title),
                description = stringResource(R.string.perm_contacts_desc),
                icon = Icons.Rounded.Contacts,
                granted = snap.contactsAccess,
                actionLabel = stringResource(R.string.perm_action_allow),
                onEnable = {
                    contactsLauncher.launch(Manifest.permission.READ_CONTACTS)
                },
            )
        }

        item {
            PermissionRowCard(
                title = stringResource(R.string.perm_sms_title),
                description = stringResource(R.string.perm_sms_desc),
                icon = Icons.Rounded.Sms,
                granted = snap.smsMessaging,
                actionLabel = stringResource(R.string.perm_action_allow),
                onEnable = {
                    smsLauncher.launch(
                        arrayOf(
                            Manifest.permission.READ_SMS,
                            Manifest.permission.SEND_SMS,
                            Manifest.permission.RECEIVE_SMS,
                        ),
                    )
                },
            )
        }
    }
}

@Composable
private fun PermissionRowCard(
    title: String,
    description: String,
    icon: ImageVector,
    granted: Boolean,
    actionLabel: String,
    onEnable: () -> Unit,
    helperNote: String? = null,
    secondaryActionLabel: String? = null,
    onSecondaryAction: (() -> Unit)? = null,
) {
    val colors = pulseColors()
    ObsidianCard(
        borderColor = if (granted) {
            colors.emerald.copy(alpha = 0.28f)
        } else {
            colors.amber.copy(alpha = 0.34f)
        },
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(colors.elevated)
                    .border(1.dp, colors.borderStrong, RoundedCornerShape(10.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = if (granted) colors.emerald else colors.amber,
                    modifier = Modifier.size(19.dp),
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(text = title, style = MaterialTheme.typography.titleMedium)
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = description,
                    style = MaterialTheme.typography.bodyMedium.copy(color = colors.textSecondary),
                )
            }
        }
        if (!helperNote.isNullOrBlank()) {
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = helperNote,
                style = MaterialTheme.typography.labelMedium.copy(
                    color = colors.amber,
                ),
            )
        }
        Spacer(modifier = Modifier.height(10.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            StatusPill(
                label = stringResource(
                    if (granted) R.string.perm_badge_granted else R.string.perm_badge_required,
                ),
                dotColor = if (granted) colors.emerald else colors.amber,
                textColor = if (granted) colors.emerald else colors.amber,
            )
            if (granted) {
                Icon(
                    imageVector = Icons.Rounded.CheckCircle,
                    contentDescription = null,
                    tint = colors.emerald,
                    modifier = Modifier.size(20.dp),
                )
            } else {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (!secondaryActionLabel.isNullOrBlank() && onSecondaryAction != null) {
                        ObsidianButton(
                            text = secondaryActionLabel,
                            tone = ObsidianButtonTone.Secondary,
                            height = 34.dp,
                            onClick = onSecondaryAction,
                        )
                    }
                    ObsidianButton(
                        text = actionLabel,
                        tone = ObsidianButtonTone.Accent,
                        height = 34.dp,
                        onClick = onEnable,
                    )
                }
            }
        }
    }
}
