package app.pulselink.android.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.Uri
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import app.pulselink.android.ClipboardSendActivity
import app.pulselink.android.MainActivity
import app.pulselink.android.PulseLinkApp
import app.pulselink.android.R
import app.pulselink.android.network.ConnectionState
import app.pulselink.android.util.withAppLocale
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Persistent foreground service (`foregroundServiceType="specialUse"` on API 34/35+)
 * keeping the PulseLink WebSocket, battery reporter, and Wi-Fi monitor alive.
 */
class PulseLinkService : Service() {

    companion object {
        const val CHANNEL_ID = "pulselink_link"
        const val NOTIFICATION_ID = 1001
        const val ACTION_CONNECT = "app.pulselink.android.action.CONNECT"
        const val ACTION_DISCONNECT = "app.pulselink.android.action.DISCONNECT"
        const val ACTION_SEND_FILES = "app.pulselink.android.action.SEND_FILES"
        const val ACTION_CANCEL_TRANSFER = "app.pulselink.android.action.CANCEL_TRANSFER"
        const val EXTRA_TRANSFER_ID = "transfer_id"

        fun startAndConnect(context: Context) {
            val intent = Intent(context, PulseLinkService::class.java).setAction(ACTION_CONNECT)
            ContextCompat.startForegroundService(context, intent)
        }

        fun enqueueSharedFiles(context: Context, uris: List<Uri>) {
            if (uris.isEmpty()) return
            for (uri in uris) {
                runCatching {
                    context.grantUriPermission(
                        context.packageName,
                        uri,
                        Intent.FLAG_GRANT_READ_URI_PERMISSION,
                    )
                }
            }
            val clip = ClipData.newUri(context.contentResolver, "shared_files", uris.first())
            for (i in 1 until uris.size) {
                clip.addItem(ClipData.Item(uris[i]))
            }
            val intent = Intent(context, PulseLinkService::class.java).apply {
                action = ACTION_SEND_FILES
                clipData = clip
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, PulseLinkService::class.java))
        }
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var stateJob: Job? = null
    private var networkCallbackRegistered = false
    private var batteryReceiverRegistered = false

    private val engine get() = (application as PulseLinkApp).engine
    private val callSyncManager get() = (application as PulseLinkApp).callSyncManager
    private val smsSyncManager get() = (application as PulseLinkApp).smsSyncManager
    private val fileTransferManager get() = (application as PulseLinkApp).fileTransferManager

    private val batteryReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            engine.sendDeviceStatus(force = false)
        }
    }

    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            engine.onNetworkAvailable()
            engine.sendDeviceStatus(force = true)
        }

        override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                engine.onNetworkAvailable()
            }
        }

        override fun onLost(network: Network) {
            engine.refreshLocalBatteryAndWifi()
        }
    }

    override fun onCreate() {
        super.onCreate()
        ensureChannel()
        promoteForeground(engine.connectionState.value)
        registerMonitors()

        stateJob = scope.launch {
            engine.connectionState.collectLatest { state ->
                updateNotification(state)
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_DISCONNECT -> {
                engine.disconnect(manual = true)
                ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_CONNECT, null -> {
                promoteForeground(engine.connectionState.value)
                engine.connect(manual = intent?.action == ACTION_CONNECT)
            }
            ACTION_SEND_FILES -> {
                promoteForeground(engine.connectionState.value)
                val clip = intent.clipData
                val uris = buildList {
                    if (clip != null) {
                        for (i in 0 until clip.itemCount) {
                            clip.getItemAt(i).uri?.let { add(it) }
                        }
                    }
                }
                if (uris.isNotEmpty()) {
                    scope.launch {
                        if (!engine.isConnected()) {
                            engine.connect(manual = false)
                            withTimeoutOrNull(3_000L) {
                                engine.connectionState.first { it is ConnectionState.Connected }
                            }
                        }
                        fileTransferManager.enqueueUploads(uris)
                    }
                }
            }
            ACTION_CANCEL_TRANSFER -> {
                val tid = intent.getStringExtra(EXTRA_TRANSFER_ID)
                if (!tid.isNullOrBlank()) {
                    fileTransferManager.cancelTransfer(tid, notifyPeer = true)
                }
            }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        stateJob?.cancel()
        unregisterMonitors()
        scope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun promoteForeground(state: ConnectionState) {
        val notification = buildNotification(state)
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        } else {
            0
        }
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
    }

    private fun updateNotification(state: ConnectionState) {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        nm.notify(NOTIFICATION_ID, buildNotification(state))
    }

    private fun buildNotification(state: ConnectionState): Notification {
        val openAppIntent = PendingIntent.getActivity(
            this,
            1,
            Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val sendClipboardIntent = PendingIntent.getActivity(
            this,
            2,
            ClipboardSendActivity.createIntent(this),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val disconnectIntent = PendingIntent.getService(
            this,
            3,
            Intent(this, PulseLinkService::class.java).setAction(ACTION_DISCONNECT),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val lCtx = withAppLocale()
        val (title, text) = when (state) {
            is ConnectionState.Connected -> {
                val via = lCtx.getString(state.transport.labelRes())
                lCtx.getString(R.string.service_notif_connected_title, state.desktopName) to
                    lCtx.getString(R.string.service_notif_connected_text, via)
            }
            is ConnectionState.Connecting -> {
                val via = lCtx.getString(state.transport.labelRes())
                lCtx.getString(R.string.service_notif_connecting_title, state.desktopName) to
                    lCtx.getString(R.string.service_notif_connecting_text, via)
            }
            is ConnectionState.AuthError ->
                lCtx.getString(R.string.service_notif_disconnected_title) to state.reason
            ConnectionState.Disconnected ->
                lCtx.getString(R.string.service_notif_disconnected_title) to
                    lCtx.getString(R.string.service_notif_disconnected_text)
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_seam)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setSilent(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openAppIntent)
            .addAction(0, lCtx.getString(R.string.service_action_send_clipboard), sendClipboardIntent)
            .addAction(0, lCtx.getString(R.string.service_action_disconnect), disconnectIntent)
            .build()
    }

    private fun ensureChannel() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.notif_channel_name),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = getString(R.string.notif_channel_desc)
            setShowBadge(false)
            enableLights(false)
            enableVibration(false)
        }
        nm.createNotificationChannel(channel)
    }

    private fun registerMonitors() {
        callSyncManager.startMonitoring()
        smsSyncManager.startMonitoring()
        if (!batteryReceiverRegistered) {
            try {
                ContextCompat.registerReceiver(
                    this,
                    batteryReceiver,
                    IntentFilter(Intent.ACTION_BATTERY_CHANGED),
                    ContextCompat.RECEIVER_NOT_EXPORTED,
                )
                batteryReceiverRegistered = true
            } catch (_: Throwable) {
            }
        }
        if (!networkCallbackRegistered) {
            try {
                val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                val request = NetworkRequest.Builder()
                    .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                    .build()
                cm?.registerNetworkCallback(request, networkCallback)
                networkCallbackRegistered = true
            } catch (_: Throwable) {
            }
        }
    }

    private fun unregisterMonitors() {
        callSyncManager.stopMonitoring()
        smsSyncManager.stopMonitoring()
        if (batteryReceiverRegistered) {
            try {
                unregisterReceiver(batteryReceiver)
            } catch (_: Throwable) {
            } finally {
                batteryReceiverRegistered = false
            }
        }
        if (networkCallbackRegistered) {
            try {
                val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                cm?.unregisterNetworkCallback(networkCallback)
            } catch (_: Throwable) {
            } finally {
                networkCallbackRegistered = false
            }
        }
    }
}
