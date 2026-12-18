package app.pulselink.android.network

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Build
import app.pulselink.android.BuildConfig
import app.pulselink.android.data.ActiveTransport
import app.pulselink.android.data.AppPreferences
import app.pulselink.android.data.AuthPayload
import app.pulselink.android.data.AuthResultPayload
import app.pulselink.android.data.BatteryInfo
import app.pulselink.android.data.CallActionPayload
import app.pulselink.android.data.CallLogRequestPayload
import app.pulselink.android.data.CallLogResponsePayload
import app.pulselink.android.data.CallStateChangedPayload
import app.pulselink.android.data.ClipboardUpdatePayload
import app.pulselink.android.data.CloseCodes
import app.pulselink.android.data.ContactsRequestPayload
import app.pulselink.android.data.ContactsResponsePayload
import app.pulselink.android.data.DeviceStatusPayload
import app.pulselink.android.data.ErrorPayload
import app.pulselink.android.data.FileCancelPayload
import app.pulselink.android.data.FileCompletePayload
import app.pulselink.android.data.FileOfferPayload
import app.pulselink.android.data.FileProgressPayload
import app.pulselink.android.data.FileUploadInitPayload
import app.pulselink.android.data.NetworkInfo
import app.pulselink.android.data.NotificationKeyPayload
import app.pulselink.android.data.NotificationPostedPayload
import app.pulselink.android.data.NotificationReplyPayload
import app.pulselink.android.data.PacketEnvelope
import app.pulselink.android.data.PacketType
import app.pulselink.android.data.PairedDesktop
import app.pulselink.android.data.PingPayload
import app.pulselink.android.data.ProtocolConstants
import app.pulselink.android.data.PulseJson
import app.pulselink.android.data.SimInfoPayload
import app.pulselink.android.data.SmsMessagesRequestPayload
import app.pulselink.android.data.SmsMessagesResponsePayload
import app.pulselink.android.data.SmsSendPayload
import app.pulselink.android.data.SmsSendResultPayload
import app.pulselink.android.data.SmsThreadsRequestPayload
import app.pulselink.android.data.SmsThreadsResponsePayload
import app.pulselink.android.data.SmsUpdatedPayload
import app.pulselink.android.data.TransportMode
import app.pulselink.android.data.UserSettings
import app.pulselink.android.service.CallSyncManager
import app.pulselink.android.service.ClipboardSyncManager
import app.pulselink.android.service.ContactsAndCallsRepository
import app.pulselink.android.service.FileTransferManager
import app.pulselink.android.service.PermissionDeniedException
import app.pulselink.android.service.PulseLinkService
import app.pulselink.android.service.PulseNotificationListener
import app.pulselink.android.service.SmsSyncManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.min

interface ActiveLink {
    val transport: ActiveTransport
    fun send(json: String): Boolean
    fun close(code: Int, reason: String)
}

sealed interface ConnectionState {
    data object Disconnected : ConnectionState
    data class Connecting(
        val host: String,
        val port: Int,
        val desktopName: String,
        val attempt: Int,
        val transport: ActiveTransport = ActiveTransport.WIFI,
    ) : ConnectionState

    data class Connected(
        val desktopName: String,
        val host: String,
        val port: Int,
        val os: String,
        val connectedAtMs: Long,
        val transport: ActiveTransport = ActiveTransport.WIFI,
    ) : ConnectionState

    data class AuthError(val reason: String) : ConnectionState
}

data class TelemetrySnapshot(
    val batteryLevel: Int = 100,
    val isCharging: Boolean = false,
    val wifiConnected: Boolean = false,
    val latencyMs: Long? = null,
    val lastSyncedAtMs: Long? = null,
    val notificationsSynced: Int = 0,
    val repliesHandled: Int = 0,
    val clipboardsSynced: Int = 0,
)

enum class LogDirection { IN, OUT, SYS, ERR }

data class EventLogEntry(
    val id: Long,
    val timeLabel: String,
    val direction: LogDirection,
    val summary: String,
)

data class HttpLinkCredentials(
    val host: String,
    val port: Int,
    val token: String,
)

private sealed interface TransportCandidate {
    data class Ws(
        val host: String,
        val port: Int,
        val transport: ActiveTransport,
        val fastProbe: Boolean,
    ) : TransportCandidate

    data class Bt(
        val address: String,
        val name: String?,
    ) : TransportCandidate
}

/**
 * Core transport-agnostic session engine implementing `/docs/PROTOCOL.md` v1
 * across Wi-Fi WebSocket, USB `adb reverse` WebSocket, and Bluetooth Classic RFCOMM.
 */
class PulseLinkEngine(
    private val context: Context,
    val preferences: AppPreferences,
    val clipboardManager: ClipboardSyncManager,
    val contactsAndCallsRepository: ContactsAndCallsRepository,
    val callSyncManager: CallSyncManager,
    val smsSyncManager: SmsSyncManager,
    val fileTransferManager: FileTransferManager,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val client = OkHttpClient.Builder()
        .connectTimeout(6, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .writeTimeout(10, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false)
        .build()

    private val fastUsbClient = OkHttpClient.Builder()
        .connectTimeout(1200, TimeUnit.MILLISECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .writeTimeout(10, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false)
        .build()

    private val _connectionState = MutableStateFlow<ConnectionState>(ConnectionState.Disconnected)
    val connectionState: StateFlow<ConnectionState> = _connectionState.asStateFlow()

    private val _telemetry = MutableStateFlow(TelemetrySnapshot())
    val telemetry: StateFlow<TelemetrySnapshot> = _telemetry.asStateFlow()

    private val _eventLog = MutableStateFlow<List<EventLogEntry>>(emptyList())
    val eventLog: StateFlow<List<EventLogEntry>> = _eventLog.asStateFlow()

    private val _settingsSnapshot = MutableStateFlow<UserSettings?>(null)
    val settingsSnapshot: StateFlow<UserSettings?> = _settingsSnapshot.asStateFlow()

    private val logSeq = AtomicLong(0L)
    private val sessionSeq = AtomicLong(0L)
    private val pingNonceSeq = AtomicLong(1L)
    private val reconnectAttempt = AtomicInteger(0)

    @Volatile
    private var activeLink: ActiveLink? = null

    @Volatile
    private var activeSessionId: Long = 0L

    @Volatile
    private var isAuthenticated: Boolean = false

    @Volatile
    private var lastFrameReceivedMs: Long = 0L

    @Volatile
    private var lastPingSentNonce: Long = -1L

    @Volatile
    private var lastPingSentAtMs: Long = 0L

    @Volatile
    private var lastStatusSentAtMs: Long = 0L

    @Volatile
    private var lastStatusBattery: BatteryInfo? = null

    @Volatile
    private var lastStatusWifi: Boolean? = null

    @Volatile
    private var lastStatusSims: List<SimInfoPayload>? = null

    private var heartbeatJob: Job? = null
    private var reconnectJob: Job? = null
    private var btConnectJob: Job? = null
    private var candidateIndex = 0
    private var roundTriesInPass = 0
    private val timeFormatter = SimpleDateFormat("HH:mm:ss", Locale.US)

    init {
        scope.launch {
            preferences.ensureDeviceId()
            preferences.settingsFlow.collectLatest { s ->
                _settingsSnapshot.value = s
            }
        }
        refreshLocalBatteryAndWifi()
    }

    fun currentSettings(): UserSettings? = _settingsSnapshot.value

    fun isConnected(): Boolean =
        _connectionState.value is ConnectionState.Connected && activeLink != null && isAuthenticated

    fun activeTransport(): ActiveTransport? =
        (_connectionState.value as? ConnectionState.Connected)?.transport

    fun activeHttpCredentials(): HttpLinkCredentials? {
        val state = _connectionState.value as? ConnectionState.Connected ?: return null
        if (state.transport == ActiveTransport.BLUETOOTH || state.port <= 0) return null
        val token = _settingsSnapshot.value?.pairedDesktop?.token ?: return null
        if (token.isBlank()) return null
        return HttpLinkCredentials(host = state.host, port = state.port, token = token)
    }

    fun isClipboardSyncEnabled(): Boolean = _settingsSnapshot.value?.clipboardSync ?: true

    fun isNotificationSyncEnabled(): Boolean = _settingsSnapshot.value?.notificationSync ?: true

    fun switchConnectionMode(mode: TransportMode) {
        scope.launch {
            preferences.setConnectionMode(mode)
            _settingsSnapshot.update { it?.copy(connectionMode = mode) }
            candidateIndex = 0
            roundTriesInPass = 0
            reconnectAttempt.set(0)
            appendLog(LogDirection.SYS, "Connection mode -> ${mode.label}")

            val settings = preferences.currentSettings()
            val desktop = settings.pairedDesktop
            if (desktop != null && desktop.isConfigured) {
                preferences.setUserManuallyDisconnected(false)
                openTransportAttempt(settings, desktop)
            } else {
                disconnect(manual = false)
            }
        }
    }

    fun connect(manual: Boolean = true) {
        scope.launch {
            val settings = preferences.currentSettings()
            if (manual) {
                preferences.setUserManuallyDisconnected(false)
                reconnectAttempt.set(0)
                candidateIndex = 0
                roundTriesInPass = 0
            }
            val desktop = settings.pairedDesktop
            if (desktop == null || !desktop.isConfigured) {
                _connectionState.value = ConnectionState.Disconnected
                return@launch
            }
            openTransportAttempt(settings, desktop)
        }
    }

    fun disconnect(manual: Boolean = true) {
        reconnectJob?.cancel()
        reconnectJob = null
        heartbeatJob?.cancel()
        heartbeatJob = null
        btConnectJob?.cancel()
        btConnectJob = null

        scope.launch {
            if (manual) {
                preferences.setUserManuallyDisconnected(true)
            }
            val link = activeLink
            activeLink = null
            isAuthenticated = false
            activeSessionId = sessionSeq.incrementAndGet()
            link?.close(CloseCodes.NORMAL, if (manual) "user disconnected" else "closing")
            _connectionState.value = ConnectionState.Disconnected
            _telemetry.update { it.copy(latencyMs = null) }
            if (manual) {
                appendLog(LogDirection.SYS, "Disconnected by user")
            }
        }
    }

    fun onNetworkAvailable() {
        val state = _connectionState.value
        val settings = _settingsSnapshot.value ?: return
        if (!settings.autoReconnect || settings.userManuallyDisconnected) return
        if (settings.connectionMode == TransportMode.BLUETOOTH) return
        if (settings.pairedDesktop?.isConfigured != true) return

        refreshLocalBatteryAndWifi()
        if (state is ConnectionState.Disconnected || state is ConnectionState.Connecting) {
            reconnectAttempt.set(0)
            roundTriesInPass = 0
            connect(manual = false)
        }
    }

    private fun buildCandidates(
        settings: UserSettings,
        desktop: PairedDesktop,
    ): List<TransportCandidate> {
        val btAddr = (settings.pairedBtAddress ?: desktop.btAddress)?.trim()?.takeIf { it.isNotEmpty() }
        val btName = settings.pairedBtName ?: desktop.btName

        return when (settings.connectionMode) {
            TransportMode.USB -> listOf(
                TransportCandidate.Ws(
                    host = "127.0.0.1",
                    port = desktop.port,
                    transport = ActiveTransport.USB,
                    fastProbe = false,
                ),
            )

            TransportMode.WIFI -> desktop.candidateWifiHosts().map { h ->
                TransportCandidate.Ws(
                    host = h,
                    port = desktop.port,
                    transport = ActiveTransport.WIFI,
                    fastProbe = false,
                )
            }

            TransportMode.BLUETOOTH -> {
                if (btAddr != null) listOf(TransportCandidate.Bt(btAddr, btName)) else emptyList()
            }

            TransportMode.AUTO -> buildList {
                add(
                    TransportCandidate.Ws(
                        host = "127.0.0.1",
                        port = desktop.port,
                        transport = ActiveTransport.USB,
                        fastProbe = true,
                    ),
                )
                desktop.candidateWifiHosts().forEach { h ->
                    add(
                        TransportCandidate.Ws(
                            host = h,
                            port = desktop.port,
                            transport = ActiveTransport.WIFI,
                            fastProbe = false,
                        ),
                    )
                }
                if (btAddr != null &&
                    BluetoothTransportManager.hasConnectPermission(context) &&
                    BluetoothTransportManager.isBluetoothEnabled(context)
                ) {
                    add(TransportCandidate.Bt(btAddr, btName))
                }
            }
        }
    }

    private fun openTransportAttempt(settings: UserSettings, desktop: PairedDesktop) {
        val candidates = buildCandidates(settings, desktop)
        if (candidates.isEmpty()) {
            _connectionState.value = ConnectionState.Disconnected
            val hint = when (settings.connectionMode) {
                TransportMode.BLUETOOTH -> "No paired PC Bluetooth address saved"
                TransportMode.WIFI -> "No desktop Wi-Fi host configured"
                else -> "No connection target configured"
            }
            appendLog(LogDirection.ERR, hint)
            return
        }

        reconnectJob?.cancel()
        heartbeatJob?.cancel()
        btConnectJob?.cancel()
        activeLink?.close(CloseCodes.NORMAL, "reconnecting")

        val chosen = candidates[candidateIndex % candidates.size]
        roundTriesInPass++

        val sessionId = sessionSeq.incrementAndGet()
        activeSessionId = sessionId
        isAuthenticated = false

        when (chosen) {
            is TransportCandidate.Ws -> openWebSocketCandidate(settings, desktop, chosen, sessionId)
            is TransportCandidate.Bt -> openBluetoothCandidate(settings, desktop, chosen, sessionId)
        }
    }

    private fun openWebSocketCandidate(
        settings: UserSettings,
        desktop: PairedDesktop,
        cand: TransportCandidate.Ws,
        sessionId: Long,
    ) {
        val attempt = reconnectAttempt.get() + 1
        _connectionState.value = ConnectionState.Connecting(
            host = cand.host,
            port = cand.port,
            desktopName = desktop.desktopName,
            attempt = attempt,
            transport = cand.transport,
        )
        appendLog(
            LogDirection.SYS,
            "Connecting ${cand.transport.label} ws://${cand.host}:${cand.port}/ (try #$attempt)",
        )

        val request = Request.Builder()
            .url("ws://${cand.host}:${cand.port}/")
            .build()

        val httpClient = if (cand.fastProbe) fastUsbClient else client
        val ws = httpClient.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                if (activeSessionId != sessionId) {
                    webSocket.close(CloseCodes.NORMAL, "stale")
                    return
                }
                lastFrameReceivedMs = System.currentTimeMillis()
                sendAuthOverLink(
                    link = ActiveWebSocketLink(webSocket, cand.transport),
                    settings = settings,
                    desktop = desktop,
                )
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                if (activeSessionId != sessionId) return
                lastFrameReceivedMs = System.currentTimeMillis()
                val link = activeLink ?: return
                handleIncomingFrame(link, sessionId, desktop, cand.host, cand.port, text)
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(code, reason)
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                if (activeSessionId != sessionId) return
                handleDisconnectEvent(sessionId, code, reason.ifBlank { "closed" })
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                if (activeSessionId != sessionId) return
                val msg = t.message ?: t::class.java.simpleName
                handleDisconnectEvent(sessionId, 0, msg)
            }
        })
        activeLink = ActiveWebSocketLink(ws, cand.transport)
    }

    private fun openBluetoothCandidate(
        settings: UserSettings,
        desktop: PairedDesktop,
        cand: TransportCandidate.Bt,
        sessionId: Long,
    ) {
        val attempt = reconnectAttempt.get() + 1
        val label = cand.name?.takeIf { it.isNotBlank() } ?: desktop.desktopName
        _connectionState.value = ConnectionState.Connecting(
            host = cand.address,
            port = 0,
            desktopName = label,
            attempt = attempt,
            transport = ActiveTransport.BLUETOOTH,
        )
        appendLog(
            LogDirection.SYS,
            "Connecting Bluetooth RFCOMM -> ${cand.address} (try #$attempt)",
        )

        btConnectJob = scope.launch(Dispatchers.IO) {
            BluetoothTransportManager.openRfcommSession(
                context = context,
                scope = scope,
                targetAddress = cand.address,
                onConnected = { link ->
                    if (activeSessionId != sessionId) {
                        link.close(CloseCodes.NORMAL, "stale")
                        return@openRfcommSession
                    }
                    activeLink = link
                    lastFrameReceivedMs = System.currentTimeMillis()
                    sendAuthOverLink(link, settings, desktop)
                },
                onFrame = { raw ->
                    if (activeSessionId != sessionId) return@openRfcommSession
                    lastFrameReceivedMs = System.currentTimeMillis()
                    val link = activeLink ?: return@openRfcommSession
                    handleIncomingFrame(link, sessionId, desktop, cand.address, 0, raw)
                },
                onClosed = { code, reason ->
                    if (activeSessionId != sessionId) return@openRfcommSession
                    handleDisconnectEvent(sessionId, code, reason)
                },
            )
        }
    }

    private fun sendAuthOverLink(
        link: ActiveLink,
        settings: UserSettings,
        desktop: PairedDesktop,
    ) {
        val model = listOf(Build.MANUFACTURER, Build.MODEL)
            .filter { !it.isNullOrBlank() }
            .joinToString(" ")
            .ifBlank { Build.MODEL }

        val authPayload = AuthPayload(
            token = desktop.token,
            deviceId = settings.deviceId,
            deviceName = settings.deviceName,
            model = model,
            platform = "android",
            osVersion = Build.VERSION.RELEASE,
            appVersion = BuildConfig.VERSION_NAME,
            protocolVersion = ProtocolConstants.PROTOCOL_VERSION,
            transport = link.transport.wire,
        )
        val envelope = PacketEnvelope.create(PacketType.AUTH, authPayload)
        link.send(envelope.toJsonString())
        appendLog(LogDirection.OUT, "auth (${link.transport.label}) -> ${desktop.desktopName}")
    }

    private fun handleIncomingFrame(
        link: ActiveLink,
        sessionId: Long,
        desktop: PairedDesktop,
        host: String,
        port: Int,
        raw: String,
    ) {
        val env = try {
            PulseJson.decodeFromString<PacketEnvelope>(raw)
        } catch (e: Exception) {
            appendLog(LogDirection.ERR, "Malformed packet: ${e.message}")
            return
        }

        when (env.kind) {
            PacketType.AUTH_RESULT -> {
                val res = runCatching { env.parsePayload<AuthResultPayload>() }.getOrNull() ?: return
                if (res.ok) {
                    isAuthenticated = true
                    reconnectAttempt.set(0)
                    roundTriesInPass = 0
                    val resolvedName = res.desktopName.ifBlank { desktop.desktopName }
                    _connectionState.value = ConnectionState.Connected(
                        desktopName = resolvedName,
                        host = host,
                        port = port,
                        os = res.os.ifBlank { "desktop" },
                        connectedAtMs = System.currentTimeMillis(),
                        transport = link.transport,
                    )
                    _telemetry.update { it.copy(lastSyncedAtMs = System.currentTimeMillis()) }
                    appendLog(
                        LogDirection.IN,
                        "auth_result ok (${link.transport.label} · $resolvedName · ${res.os})",
                    )

                    scope.launch {
                        preferences.updateDesktopIdentity(res.desktopId, resolvedName)
                    }
                    startHeartbeat(sessionId, link)
                    sendDeviceStatus(force = true)
                    callSyncManager.pushCurrentCallIfActive()
                    smsSyncManager.ensureObserverRegistered()
                } else {
                    isAuthenticated = false
                    val reason = res.reason ?: "auth_rejected"
                    _connectionState.value = ConnectionState.AuthError(reason)
                    appendLog(LogDirection.ERR, "auth_result rejected: $reason")
                    link.close(CloseCodes.INVALID_TOKEN, reason)
                }
            }

            PacketType.PING -> {
                val ping = runCatching { env.parsePayload<PingPayload>() }.getOrNull() ?: PingPayload()
                sendPacket(PacketType.PONG, ping)
            }

            PacketType.PONG -> {
                val pong = runCatching { env.parsePayload<PingPayload>() }.getOrNull()
                val nonce = (pong?.nonce as? JsonPrimitive)?.longOrNull
                if (nonce != null && nonce == lastPingSentNonce) {
                    val rtt = (System.currentTimeMillis() - lastPingSentAtMs).coerceAtLeast(1L)
                    _telemetry.update {
                        it.copy(latencyMs = rtt, lastSyncedAtMs = System.currentTimeMillis())
                    }
                }
            }

            PacketType.NOTIFICATION_REPLY -> {
                val reply = runCatching { env.parsePayload<NotificationReplyPayload>() }.getOrNull() ?: return
                appendLog(LogDirection.IN, "notification_reply -> ${reply.text.take(36)}")
                val ok = PulseNotificationListener.executeReply(reply.key, reply.text)
                if (ok) {
                    _telemetry.update {
                        it.copy(
                            repliesHandled = it.repliesHandled + 1,
                            lastSyncedAtMs = System.currentTimeMillis(),
                        )
                    }
                } else {
                    sendPacket(
                        PacketType.ERROR,
                        ErrorPayload(
                            code = "reply_failed",
                            message = "RemoteInput action unavailable or expired",
                            reference = env.id,
                        ),
                    )
                    appendLog(LogDirection.ERR, "reply_failed for ${reply.key}")
                }
            }

            PacketType.NOTIFICATION_DISMISS -> {
                val dismiss = runCatching { env.parsePayload<NotificationKeyPayload>() }.getOrNull() ?: return
                appendLog(LogDirection.IN, "notification_dismiss")
                PulseNotificationListener.dismissFromDesktop(dismiss.key)
            }

            PacketType.CLIPBOARD_UPDATE -> {
                val clip = runCatching { env.parsePayload<ClipboardUpdatePayload>() }.getOrNull() ?: return
                if (isClipboardSyncEnabled()) {
                    clipboardManager.onDesktopClipboard(clip.text)
                    _telemetry.update {
                        it.copy(
                            clipboardsSynced = it.clipboardsSynced + 1,
                            lastSyncedAtMs = System.currentTimeMillis(),
                        )
                    }
                    appendLog(LogDirection.IN, "clipboard_update (${clip.text.length} chars)")
                }
            }

            PacketType.CALL_ACTION -> {
                val action = runCatching { env.parsePayload<CallActionPayload>() }.getOrNull() ?: return
                appendLog(LogDirection.IN, "call_action · ${action.action}")
                scope.launch {
                    callSyncManager.handleCallAction(action).onFailure { err ->
                        val code = (err as? PermissionDeniedException)?.code ?: "call_action_failed"
                        sendPacket(
                            PacketType.ERROR,
                            ErrorPayload(
                                code = code,
                                message = err.message ?: "Call action failed",
                                reference = env.id,
                            ),
                        )
                        appendLog(LogDirection.ERR, "$code: ${err.message}")
                    }
                }
            }

            PacketType.CALL_LOG_REQUEST -> {
                val req = runCatching { env.parsePayload<CallLogRequestPayload>() }.getOrNull()
                    ?: CallLogRequestPayload(requestId = env.id)
                appendLog(LogDirection.IN, "call_log_request (limit=${req.limit})")
                scope.launch {
                    contactsAndCallsRepository.queryCallLog(req.limit)
                        .onSuccess { items ->
                            sendCallLogResponse(CallLogResponsePayload(requestId = req.requestId, items = items))
                        }
                        .onFailure { err ->
                            val code = (err as? PermissionDeniedException)?.code ?: "call_log_failed"
                            sendPacket(
                                PacketType.ERROR,
                                ErrorPayload(code = code, message = err.message, reference = env.id),
                            )
                            appendLog(LogDirection.ERR, "$code: ${err.message}")
                        }
                }
            }

            PacketType.CONTACTS_REQUEST -> {
                val req = runCatching { env.parsePayload<ContactsRequestPayload>() }.getOrNull()
                    ?: ContactsRequestPayload(requestId = env.id)
                appendLog(LogDirection.IN, "contacts_request")
                scope.launch {
                    contactsAndCallsRepository.queryContacts()
                        .onSuccess { items ->
                            sendContactsResponse(ContactsResponsePayload(requestId = req.requestId, items = items))
                        }
                        .onFailure { err ->
                            val code = (err as? PermissionDeniedException)?.code ?: "contacts_failed"
                            sendPacket(
                                PacketType.ERROR,
                                ErrorPayload(code = code, message = err.message, reference = env.id),
                            )
                            appendLog(LogDirection.ERR, "$code: ${err.message}")
                        }
                }
            }

            PacketType.SMS_THREADS_REQUEST -> {
                val req = runCatching { env.parsePayload<SmsThreadsRequestPayload>() }.getOrNull()
                    ?: SmsThreadsRequestPayload(requestId = env.id)
                appendLog(LogDirection.IN, "sms_threads_request (limit=${req.limit})")
                scope.launch {
                    smsSyncManager.loadThreads(req.limit)
                        .onSuccess { (sims, threads) ->
                            sendSmsThreadsResponse(
                                SmsThreadsResponsePayload(
                                    requestId = req.requestId,
                                    sims = sims,
                                    threads = threads,
                                ),
                            )
                        }
                        .onFailure { err ->
                            val code = (err as? PermissionDeniedException)?.code ?: "sms_threads_failed"
                            sendPacket(
                                PacketType.ERROR,
                                ErrorPayload(code = code, message = err.message, reference = env.id),
                            )
                            appendLog(LogDirection.ERR, "$code: ${err.message}")
                        }
                }
            }

            PacketType.SMS_MESSAGES_REQUEST -> {
                val req = runCatching { env.parsePayload<SmsMessagesRequestPayload>() }.getOrNull()
                    ?: return
                appendLog(LogDirection.IN, "sms_messages_request · ${req.threadId.ifBlank { req.address.orEmpty() }}")
                scope.launch {
                    smsSyncManager.loadMessages(req.threadId, req.address, req.limit)
                        .onSuccess { resp ->
                            sendSmsMessagesResponse(resp.copy(requestId = req.requestId))
                        }
                        .onFailure { err ->
                            val code = (err as? PermissionDeniedException)?.code ?: "sms_messages_failed"
                            sendPacket(
                                PacketType.ERROR,
                                ErrorPayload(code = code, message = err.message, reference = env.id),
                            )
                            appendLog(LogDirection.ERR, "$code: ${err.message}")
                        }
                }
            }

            PacketType.SMS_SEND -> {
                val req = runCatching { env.parsePayload<SmsSendPayload>() }.getOrNull() ?: return
                appendLog(LogDirection.IN, "sms_send -> ${req.address}")
                scope.launch {
                    smsSyncManager.sendSms(req)
                        .onSuccess { res ->
                            sendSmsSendResult(res)
                        }
                        .onFailure { err ->
                            val code = (err as? PermissionDeniedException)?.code ?: "sms_send_failed"
                            sendSmsSendResult(
                                SmsSendResultPayload(
                                    requestId = req.requestId,
                                    success = false,
                                    error = err.message,
                                ),
                            )
                            sendPacket(
                                PacketType.ERROR,
                                ErrorPayload(code = code, message = err.message, reference = env.id),
                            )
                            appendLog(LogDirection.ERR, "$code: ${err.message}")
                        }
                }
            }

            PacketType.FILE_OFFER -> {
                val offer = runCatching { env.parsePayload<FileOfferPayload>() }.getOrNull() ?: return
                appendLog(LogDirection.IN, "file_offer · ${offer.fileName}")
                fileTransferManager.handleFileOffer(offer)
            }

            PacketType.FILE_COMPLETE -> {
                val done = runCatching { env.parsePayload<FileCompletePayload>() }.getOrNull() ?: return
                fileTransferManager.handlePeerComplete(done)
            }

            PacketType.FILE_CANCEL -> {
                val cancel = runCatching { env.parsePayload<FileCancelPayload>() }.getOrNull() ?: return
                appendLog(LogDirection.IN, "file_cancel")
                fileTransferManager.cancelTransfer(cancel.transferId, notifyPeer = false)
            }

            PacketType.ERROR -> {
                val err = runCatching { env.parsePayload<ErrorPayload>() }.getOrNull()
                appendLog(LogDirection.ERR, "peer error ${err?.code}: ${err?.message}")
                if (err?.code == "token_revoked") {
                    isAuthenticated = false
                    _connectionState.value = ConnectionState.AuthError("token_revoked")
                    link.close(CloseCodes.TOKEN_REVOKED, "token_revoked")
                }
            }

            else -> {
                // Forward-compatible: ignore unknown packet types (PROTOCOL.md §3)
            }
        }
    }

    private fun startHeartbeat(sessionId: Long, link: ActiveLink) {
        heartbeatJob?.cancel()
        heartbeatJob = scope.launch {
            while (isActive && activeSessionId == sessionId && isAuthenticated) {
                delay(20_000L)
                if (activeSessionId != sessionId || !isAuthenticated) break

                val idleMs = System.currentTimeMillis() - lastFrameReceivedMs
                if (idleMs > 45_000L) {
                    appendLog(LogDirection.ERR, "Idle timeout (${idleMs / 1000}s); reconnecting")
                    link.close(CloseCodes.NORMAL, "idle timeout")
                    break
                }

                val nonce = pingNonceSeq.getAndIncrement()
                lastPingSentNonce = nonce
                lastPingSentAtMs = System.currentTimeMillis()
                sendPacket(PacketType.PING, PingPayload(nonce = JsonPrimitive(nonce)))
            }
        }
    }

    private fun handleDisconnectEvent(sessionId: Long, code: Int, reason: String) {
        if (activeSessionId != sessionId) return
        val wasAuthenticated = isAuthenticated

        heartbeatJob?.cancel()
        activeLink = null
        isAuthenticated = false
        fileTransferManager.cancelAllActive()
        _telemetry.update { it.copy(latencyMs = null) }

        val permanentAuthStop = when (code) {
            CloseCodes.INVALID_TOKEN -> "invalid_token"
            CloseCodes.TOKEN_REVOKED -> "token_revoked"
            CloseCodes.UNSUPPORTED_VERSION -> "unsupported_version"
            CloseCodes.REPLACED -> "replaced"
            else -> null
        }

        if (permanentAuthStop != null) {
            _connectionState.value = ConnectionState.AuthError(permanentAuthStop)
            appendLog(LogDirection.ERR, "Session closed ($code: $permanentAuthStop)")
            return
        }

        if (_connectionState.value is ConnectionState.AuthError) return

        _connectionState.value = ConnectionState.Disconnected
        appendLog(LogDirection.ERR, "Disconnected ($code: $reason)")

        if (code == CloseCodes.NORMAL) return

        // In multi-transport fallback, try the remaining candidates immediately before backing off.
        scope.launch {
            val settings = preferences.currentSettings()
            if (!settings.autoReconnect || settings.userManuallyDisconnected) return@launch
            val desktop = settings.pairedDesktop ?: return@launch
            if (!desktop.isConfigured) return@launch

            val candidates = buildCandidates(settings, desktop)
            if (!wasAuthenticated && candidates.size > 1 && roundTriesInPass < candidates.size) {
                candidateIndex++
                openTransportAttempt(settings, desktop)
                return@launch
            }

            roundTriesInPass = 0
            candidateIndex++
            scheduleReconnect(settings, desktop)
        }
    }

    private fun scheduleReconnect(settings: UserSettings, desktop: PairedDesktop) {
        reconnectJob?.cancel()
        reconnectJob = scope.launch {
            if (!settings.autoReconnect || settings.userManuallyDisconnected) return@launch
            if (!desktop.isConfigured) return@launch

            val attempt = reconnectAttempt.getAndIncrement()
            val delaySec = min(30L, 1L shl min(attempt, 5))
            val candidates = buildCandidates(settings, desktop)
            val preview = candidates.firstOrNull()
            val (previewHost, previewPort, previewTransport) = when (preview) {
                is TransportCandidate.Ws -> Triple(preview.host, preview.port, preview.transport)
                is TransportCandidate.Bt -> Triple(preview.address, 0, ActiveTransport.BLUETOOTH)
                null -> Triple(desktop.host, desktop.port, ActiveTransport.WIFI)
            }
            _connectionState.value = ConnectionState.Connecting(
                host = previewHost,
                port = previewPort,
                desktopName = desktop.desktopName,
                attempt = attempt + 1,
                transport = previewTransport,
            )
            delay(delaySec * 1_000L)
            if (isActive && !preferences.currentSettings().userManuallyDisconnected) {
                openTransportAttempt(preferences.currentSettings(), desktop)
            }
        }
    }

    private inline fun <reified T> sendPacket(kind: String, payload: T): Boolean {
        val link = activeLink ?: return false
        if (!isAuthenticated && kind != PacketType.AUTH) return false
        val json = PacketEnvelope.create(kind, payload).toJsonString()
        return link.send(json)
    }

    fun sendNotificationPosted(payload: NotificationPostedPayload): Boolean {
        if (!isConnected()) return false
        val sent = sendPacket(PacketType.NOTIFICATION_POSTED, payload)
        if (sent) {
            _telemetry.update {
                it.copy(
                    notificationsSynced = it.notificationsSynced + 1,
                    lastSyncedAtMs = System.currentTimeMillis(),
                )
            }
            appendLog(LogDirection.OUT, "notification_posted · ${payload.appName}")
        }
        return sent
    }

    fun sendNotificationRemoved(key: String): Boolean {
        if (!isConnected()) return false
        val sent = sendPacket(PacketType.NOTIFICATION_REMOVED, NotificationKeyPayload(key))
        if (sent) {
            appendLog(LogDirection.OUT, "notification_removed")
        }
        return sent
    }

    fun sendClipboardFromPhone(text: String, autoCopy: Boolean = false): Boolean {
        if (!isConnected()) return false
        val sent = sendPacket(
            PacketType.CLIPBOARD_UPDATE,
            ClipboardUpdatePayload(text = text, source = "phone", autoCopy = autoCopy),
        )
        if (sent) {
            _telemetry.update {
                it.copy(
                    clipboardsSynced = it.clipboardsSynced + 1,
                    lastSyncedAtMs = System.currentTimeMillis(),
                )
            }
            appendLog(
                LogDirection.OUT,
                "clipboard_update (${text.length} chars${if (autoCopy) ", autoCopy" else ""})",
            )
        }
        return sent
    }

    fun sendCallStateChanged(payload: CallStateChangedPayload): Boolean {
        if (!isConnected()) return false
        val sent = sendPacket(PacketType.CALL_STATE_CHANGED, payload)
        if (sent) {
            _telemetry.update { it.copy(lastSyncedAtMs = System.currentTimeMillis()) }
            val who = payload.contactName ?: payload.phoneNumber.ifBlank { "Unknown" }
            appendLog(LogDirection.OUT, "call_state_changed · ${payload.state} ($who)")
        }
        return sent
    }

    fun sendCallLogResponse(payload: CallLogResponsePayload): Boolean {
        if (!isConnected()) return false
        val sent = sendPacket(PacketType.CALL_LOG_RESPONSE, payload)
        if (sent) {
            appendLog(LogDirection.OUT, "call_log_response (${payload.items.size} items)")
        }
        return sent
    }

    fun sendContactsResponse(payload: ContactsResponsePayload): Boolean {
        if (!isConnected()) return false
        val sent = sendPacket(PacketType.CONTACTS_RESPONSE, payload)
        if (sent) {
            appendLog(LogDirection.OUT, "contacts_response (${payload.items.size} contacts)")
        }
        return sent
    }

    fun sendSmsThreadsResponse(payload: SmsThreadsResponsePayload): Boolean {
        if (!isConnected()) return false
        val sent = sendPacket(PacketType.SMS_THREADS_RESPONSE, payload)
        if (sent) {
            appendLog(LogDirection.OUT, "sms_threads_response (${payload.threads.size} threads)")
        }
        return sent
    }

    fun sendSmsMessagesResponse(payload: SmsMessagesResponsePayload): Boolean {
        if (!isConnected()) return false
        val sent = sendPacket(PacketType.SMS_MESSAGES_RESPONSE, payload)
        if (sent) {
            appendLog(LogDirection.OUT, "sms_messages_response (${payload.messages.size} msgs)")
        }
        return sent
    }

    fun sendSmsSendResult(payload: SmsSendResultPayload): Boolean {
        if (!isConnected()) return false
        val sent = sendPacket(PacketType.SMS_SEND_RESULT, payload)
        if (sent) {
            appendLog(
                LogDirection.OUT,
                if (payload.success) "sms_send_result ok" else "sms_send_result failed: ${payload.error}",
            )
        }
        return sent
    }

    fun sendSmsUpdated(payload: SmsUpdatedPayload): Boolean {
        if (!isConnected()) return false
        val sent = sendPacket(PacketType.SMS_UPDATED, payload)
        if (sent) {
            appendLog(LogDirection.OUT, "sms_updated (${payload.latestMessage.direction})")
        }
        return sent
    }

    fun sendFileUploadInit(payload: FileUploadInitPayload): Boolean {
        if (!isConnected()) return false
        val sent = sendPacket(PacketType.FILE_UPLOAD_INIT, payload)
        if (sent) {
            appendLog(LogDirection.OUT, "file_upload_init · ${payload.fileName}")
        }
        return sent
    }

    fun sendFileProgress(payload: FileProgressPayload): Boolean {
        if (!isConnected()) return false
        return sendPacket(PacketType.FILE_PROGRESS, payload)
    }

    fun sendFileComplete(payload: FileCompletePayload): Boolean {
        if (!isConnected()) return false
        val sent = sendPacket(PacketType.FILE_COMPLETE, payload)
        if (sent) {
            appendLog(
                LogDirection.OUT,
                if (payload.success) "file_complete ok" else "file_complete failed",
            )
        }
        return sent
    }

    fun sendFileCancel(transferId: String): Boolean {
        if (!isConnected()) return false
        val sent = sendPacket(PacketType.FILE_CANCEL, FileCancelPayload(transferId))
        if (sent) {
            appendLog(LogDirection.OUT, "file_cancel")
        }
        return sent
    }

    suspend fun sendSharedClipboardToPc(text: String): Boolean {
        if (text.isEmpty() || text.toByteArray(Charsets.UTF_8).size > ProtocolConstants.MAX_CLIPBOARD_BYTES) {
            return false
        }
        if (isConnected()) {
            return clipboardManager.pushTextToPc(text, force = true, autoCopy = true)
        }
        val settings = preferences.currentSettings()
        if (settings.pairedDesktop?.isConfigured != true) {
            return false
        }
        PulseLinkService.startAndConnect(context)
        val connected = withTimeoutOrNull(2_500L) {
            connectionState.first { it is ConnectionState.Connected }
        } != null
        return connected && clipboardManager.pushTextToPc(text, force = true, autoCopy = true)
    }

    fun refreshLocalBatteryAndWifi(): DeviceStatusPayload {
        val batteryIntent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = batteryIntent?.let { intent ->
            val rawLevel = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
            val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100).coerceAtLeast(1)
            if (rawLevel >= 0) ((rawLevel * 100) / scale).coerceIn(0, 100) else 100
        } ?: 100

        val status = batteryIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val charging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL

        val network = readNetworkInfo()
        val wifiConnected = network.kind == "wifi"
        val sims = smsSyncManager.loadActiveSims()

        _telemetry.update {
            it.copy(
                batteryLevel = level,
                isCharging = charging,
                wifiConnected = wifiConnected,
            )
        }
        return DeviceStatusPayload(
            battery = BatteryInfo(level = level, charging = charging),
            network = network,
            sims = sims,
        )
    }

    fun sendDeviceStatus(force: Boolean = false) {
        val status = refreshLocalBatteryAndWifi()
        if (!isConnected()) return

        val now = System.currentTimeMillis()
        val isWifi = status.network?.kind == "wifi"
        val changed = status.battery != lastStatusBattery ||
            isWifi != lastStatusWifi ||
            status.sims != lastStatusSims
        if (!force) {
            if (!changed) return
            if (now - lastStatusSentAtMs < 5_000L && status.battery.charging == lastStatusBattery?.charging) {
                return
            }
        }

        if (sendPacket(PacketType.DEVICE_STATUS, status)) {
            lastStatusBattery = status.battery
            lastStatusWifi = isWifi
            lastStatusSims = status.sims
            lastStatusSentAtMs = now
            _telemetry.update { it.copy(lastSyncedAtMs = now) }
            appendLog(
                LogDirection.OUT,
                "device_status (${status.battery.level}%${if (status.battery.charging) " ⚡" else ""}, ${status.network?.kind})",
            )
        }
    }

    @Suppress("DEPRECATION")
    private fun readNetworkInfo(): NetworkInfo {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        val active = cm?.activeNetwork
        val caps = cm?.getNetworkCapabilities(active)
        if (caps == null) {
            return NetworkInfo(kind = "none")
        }
        return when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> {
                val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
                val signal = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    val info = wm?.connectionInfo
                    info?.let { WifiManager.calculateSignalLevel(it.rssi, 5).coerceIn(0, 4) }
                } else {
                    wm?.connectionInfo?.let { WifiManager.calculateSignalLevel(it.rssi, 5).coerceIn(0, 4) }
                }
                val rawSsid = wm?.connectionInfo?.ssid
                    ?.trim('"')
                    ?.takeIf { it.isNotBlank() && it != "<unknown ssid>" }
                NetworkInfo(kind = "wifi", ssid = rawSsid, signal = signal)
            }
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> NetworkInfo(kind = "ethernet")
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> NetworkInfo(kind = "cellular")
            else -> NetworkInfo(kind = "none")
        }
    }

    fun clearEventLog() {
        _eventLog.value = emptyList()
    }

    fun appendLog(direction: LogDirection, summary: String) {
        val entry = EventLogEntry(
            id = logSeq.incrementAndGet(),
            timeLabel = timeFormatter.format(Date()),
            direction = direction,
            summary = summary,
        )
        _eventLog.update { current ->
            (listOf(entry) + current).take(60)
        }
    }
}

private class ActiveWebSocketLink(
    private val ws: WebSocket,
    override val transport: ActiveTransport,
) : ActiveLink {
    override fun send(json: String): Boolean = ws.send(json)
    override fun close(code: Int, reason: String) {
        ws.close(code, reason)
    }
}
