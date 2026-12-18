package app.pulselink.android.service

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.telecom.PhoneAccountHandle
import android.telecom.TelecomManager
import android.telephony.PhoneStateListener
import android.telephony.SubscriptionManager
import android.telephony.TelephonyCallback
import android.telephony.TelephonyManager
import androidx.annotation.RequiresApi
import androidx.core.content.ContextCompat
import app.pulselink.android.data.CallActionPayload
import app.pulselink.android.data.CallLogResponsePayload
import app.pulselink.android.data.CallStateChangedPayload
import app.pulselink.android.network.PulseLinkEngine
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * Monitors real-time Android telephony state, resolves caller identity, executes
 * incoming/outgoing call commands from the desktop via `TelecomManager`, and
 * triggers call-log refreshes after calls finish.
 */
class CallSyncManager(
    private val context: Context,
    private val repository: ContactsAndCallsRepository,
    private val engineProvider: () -> PulseLinkEngine,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val stateLock = Any()

    @Volatile
    private var activeCall: CallStateChangedPayload? = null

    private var pendingOutgoingNumber: String? = null
    private var pendingOutgoingTs: Long = 0L

    private var ringerSilencedByApp: Boolean = false
    private var previousRingerMode: Int? = null
    private var previousRingVolume: Int? = null

    private var phoneReceiverRegistered = false
    private var telephonyListenerRegistered = false
    private var api31Callback: Any? = null
    @Suppress("DEPRECATION")
    private var legacyListener: PhoneStateListener? = null
    private var callLogRefreshJob: Job? = null

    private val phoneStateReceiver = object : BroadcastReceiver() {
        @Suppress("DEPRECATION")
        override fun onReceive(ctx: Context?, intent: Intent?) {
            if (intent?.action != TelephonyManager.ACTION_PHONE_STATE_CHANGED) return
            val stateStr = intent.getStringExtra(TelephonyManager.EXTRA_STATE) ?: return
            val incomingNumber = intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER)
            val stateInt = when (stateStr) {
                TelephonyManager.EXTRA_STATE_RINGING -> TelephonyManager.CALL_STATE_RINGING
                TelephonyManager.EXTRA_STATE_OFFHOOK -> TelephonyManager.CALL_STATE_OFFHOOK
                TelephonyManager.EXTRA_STATE_IDLE -> TelephonyManager.CALL_STATE_IDLE
                else -> return
            }
            handleTelephonyTransition(stateInt, incomingNumber)
        }
    }

    fun isCallBannerActive(): Boolean {
        val s = activeCall?.state ?: return false
        return s == "ringing" || s == "dialing" || s == "active"
    }

    fun startMonitoring() {
        ensureRegistered()
    }

    fun ensureRegistered() {
        if (!phoneReceiverRegistered) {
            runCatching {
                ContextCompat.registerReceiver(
                    context,
                    phoneStateReceiver,
                    IntentFilter(TelephonyManager.ACTION_PHONE_STATE_CHANGED),
                    ContextCompat.RECEIVER_EXPORTED,
                )
                phoneReceiverRegistered = true
            }
        }

        if (telephonyListenerRegistered) return
        if (!hasPermission(Manifest.permission.READ_PHONE_STATE)) return

        val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager ?: return
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val cb = Api31CallStateCallback { state, number ->
                    handleTelephonyTransition(state, number)
                }
                tm.registerTelephonyCallback(ContextCompat.getMainExecutor(context), cb)
                api31Callback = cb
                telephonyListenerRegistered = true
            } else {
                @Suppress("DEPRECATION")
                val listener = object : PhoneStateListener() {
                    @Deprecated("Deprecated in Java")
                    override fun onCallStateChanged(state: Int, phoneNumber: String?) {
                        handleTelephonyTransition(state, phoneNumber)
                    }
                }
                @Suppress("DEPRECATION")
                tm.listen(listener, PhoneStateListener.LISTEN_CALL_STATE)
                legacyListener = listener
                telephonyListenerRegistered = true
            }
        }
    }

    fun stopMonitoring() {
        restoreRingerIfNeeded()
        if (phoneReceiverRegistered) {
            runCatching { context.unregisterReceiver(phoneStateReceiver) }
            phoneReceiverRegistered = false
        }
        if (telephonyListenerRegistered) {
            val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
            runCatching {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val cb = api31Callback as? TelephonyCallback
                    if (cb != null) tm?.unregisterTelephonyCallback(cb)
                    api31Callback = null
                } else {
                    @Suppress("DEPRECATION")
                    val listener = legacyListener
                    if (listener != null) {
                        @Suppress("DEPRECATION")
                        tm?.listen(listener, PhoneStateListener.LISTEN_NONE)
                    }
                    legacyListener = null
                }
            }
            telephonyListenerRegistered = false
        }
    }

    @SuppressLint("MissingPermission")
    fun pushCurrentCallIfActive() {
        ensureRegistered()
        var current = synchronized(stateLock) { activeCall }
        if (current == null && hasPermission(Manifest.permission.READ_PHONE_STATE)) {
            val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
            val osState = runCatching { tm?.callState }.getOrNull()
            if (osState == TelephonyManager.CALL_STATE_RINGING ||
                osState == TelephonyManager.CALL_STATE_OFFHOOK
            ) {
                handleTelephonyTransition(osState, null)
                current = synchronized(stateLock) { activeCall }
            }
        }
        if (current != null && current.state != "idle") {
            engineProvider().sendCallStateChanged(current)
        }
    }

    private fun handleTelephonyTransition(callState: Int, rawNumber: String?) {
        val numberHint = rawNumber?.trim()?.takeIf { it.isNotEmpty() }
        scope.launch {
            val now = System.currentTimeMillis()
            var emitPayload: CallStateChangedPayload? = null
            var lookupTarget: String? = null
            var scheduleLogRefresh = false

            synchronized(stateLock) {
                val cur = activeCall
                when (callState) {
                    TelephonyManager.CALL_STATE_RINGING -> {
                        if (cur != null && cur.state == "ringing") {
                            if (!numberHint.isNullOrEmpty() && cur.phoneNumber != numberHint) {
                                val updated = cur.copy(phoneNumber = numberHint)
                                activeCall = updated
                                emitPayload = updated
                                lookupTarget = numberHint
                            }
                        } else {
                            val num = numberHint.orEmpty()
                            val created = CallStateChangedPayload(
                                callId = UUID.randomUUID().toString(),
                                state = "ringing",
                                direction = "incoming",
                                phoneNumber = num,
                                contactName = null,
                                photoBase64 = null,
                                startedAt = now,
                                connectedAt = null,
                            )
                            activeCall = created
                            emitPayload = created
                            if (num.isNotEmpty()) lookupTarget = num
                        }
                    }

                    TelephonyManager.CALL_STATE_OFFHOOK -> {
                        restoreRingerIfNeeded()
                        when {
                            cur != null && cur.state == "ringing" -> {
                                val resolvedNum = numberHint ?: cur.phoneNumber
                                val updated = cur.copy(
                                    state = "active",
                                    phoneNumber = resolvedNum,
                                    connectedAt = now,
                                    ringerSilenced = false,
                                )
                                activeCall = updated
                                emitPayload = updated
                                if (updated.contactName == null && resolvedNum.isNotEmpty()) {
                                    lookupTarget = resolvedNum
                                }
                            }

                            cur != null && cur.state == "dialing" -> {
                                val resolvedNum = numberHint ?: cur.phoneNumber
                                val updated = cur.copy(
                                    state = "active",
                                    phoneNumber = resolvedNum,
                                    connectedAt = now,
                                    ringerSilenced = false,
                                )
                                activeCall = updated
                                emitPayload = updated
                            }

                            cur != null && cur.state == "active" -> {
                                if (!numberHint.isNullOrEmpty() && cur.phoneNumber.isEmpty()) {
                                    val updated = cur.copy(phoneNumber = numberHint)
                                    activeCall = updated
                                    emitPayload = updated
                                    lookupTarget = numberHint
                                }
                            }

                            else -> {
                                val pendingNum = pendingOutgoingNumber?.takeIf { now - pendingOutgoingTs < 20_000L }
                                val num = numberHint ?: pendingNum.orEmpty()
                                pendingOutgoingNumber = null
                                val created = CallStateChangedPayload(
                                    callId = UUID.randomUUID().toString(),
                                    state = "active",
                                    direction = "outgoing",
                                    phoneNumber = num,
                                    contactName = null,
                                    photoBase64 = null,
                                    startedAt = now,
                                    connectedAt = now,
                                )
                                activeCall = created
                                emitPayload = created
                                if (num.isNotEmpty()) lookupTarget = num
                            }
                        }
                    }

                    TelephonyManager.CALL_STATE_IDLE -> {
                        pendingOutgoingNumber = null
                        restoreRingerIfNeeded()
                        if (cur != null && cur.state != "idle") {
                            val ended = cur.copy(state = "idle", ringerSilenced = false)
                            activeCall = null
                            emitPayload = ended
                            scheduleLogRefresh = true
                        }
                    }
                }
            }

            val payloadToSend = emitPayload
            if (payloadToSend != null) {
                val resolved = if (lookupTarget != null) {
                    val info = repository.lookupCaller(lookupTarget!!)
                    val enriched = payloadToSend.copy(
                        contactName = info.contactName ?: payloadToSend.contactName,
                        photoBase64 = info.photoBase64 ?: payloadToSend.photoBase64,
                    )
                    synchronized(stateLock) {
                        if (activeCall?.callId == enriched.callId) {
                            activeCall = enriched
                        }
                    }
                    enriched
                } else {
                    payloadToSend
                }
                engineProvider().sendCallStateChanged(resolved)
            }

            if (scheduleLogRefresh) {
                callLogRefreshJob?.cancel()
                callLogRefreshJob = scope.launch {
                    delay(1_500L)
                    repository.queryCallLog(100).onSuccess { items ->
                        engineProvider().sendCallLogResponse(
                            CallLogResponsePayload(requestId = "auto_refresh", items = items),
                        )
                    }
                }
            }
        }
    }

    @SuppressLint("MissingPermission")
    fun handleCallAction(payload: CallActionPayload): Result<Unit> {
        val telecom = context.getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
            ?: return Result.failure(IllegalStateException("TelecomManager unavailable"))

        return when (payload.action) {
            "answer" -> {
                if (!hasPermission(Manifest.permission.ANSWER_PHONE_CALLS)) {
                    return Result.failure(
                        PermissionDeniedException(
                            "permission_denied_call_control",
                            "Grant Phone & Call Controls on your phone to answer calls.",
                        ),
                    )
                }
                restoreRingerIfNeeded()
                runCatching {
                    @Suppress("DEPRECATION")
                    telecom.acceptRingingCall()
                }
            }

            "reject", "end" -> {
                if (!hasPermission(Manifest.permission.ANSWER_PHONE_CALLS)) {
                    return Result.failure(
                        PermissionDeniedException(
                            "permission_denied_call_control",
                            "Grant Phone & Call Controls on your phone to reject or end calls.",
                        ),
                    )
                }
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
                    return Result.failure(UnsupportedOperationException("Ending calls requires Android 9+"))
                }
                restoreRingerIfNeeded()
                runCatching {
                    @Suppress("DEPRECATION")
                    val ended = telecom.endCall()
                    if (!ended) {
                        throw IllegalStateException("No active or ringing call to end")
                    }
                }
            }

            "silence_ringer" -> {
                silenceIncomingRinger(telecom)
                Result.success(Unit)
            }

            "dial" -> {
                val number = payload.phoneNumber?.trim().orEmpty()
                if (number.isEmpty()) {
                    return Result.failure(IllegalArgumentException("Phone number is empty"))
                }
                val telUri = Uri.fromParts("tel", number, null)
                val now = System.currentTimeMillis()
                pendingOutgoingNumber = number
                pendingOutgoingTs = now

                val matchedAccount = payload.subscriptionId?.let { subId ->
                    resolvePhoneAccountHandle(telecom, subId)
                }

                scope.launch {
                    val info = repository.lookupCaller(number)
                    val dialing = CallStateChangedPayload(
                        callId = UUID.randomUUID().toString(),
                        state = "dialing",
                        direction = "outgoing",
                        phoneNumber = number,
                        contactName = info.contactName,
                        photoBase64 = info.photoBase64,
                        startedAt = now,
                        connectedAt = null,
                    )
                    synchronized(stateLock) {
                        if (activeCall == null || activeCall?.state == "idle") {
                            activeCall = dialing
                        }
                    }
                    engineProvider().sendCallStateChanged(dialing)
                }

                val callExtras = Bundle().apply {
                    if (matchedAccount != null) {
                        putParcelable(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, matchedAccount)
                    }
                }

                if (hasPermission(Manifest.permission.CALL_PHONE)) {
                    runCatching {
                        telecom.placeCall(telUri, callExtras)
                    }.recoverCatching {
                        val dialIntent = Intent(Intent.ACTION_DIAL, telUri).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            if (matchedAccount != null) {
                                putExtra(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, matchedAccount)
                            }
                        }
                        context.startActivity(dialIntent)
                    }
                } else {
                    runCatching {
                        val dialIntent = Intent(Intent.ACTION_DIAL, telUri).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            if (matchedAccount != null) {
                                putExtra(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, matchedAccount)
                            }
                        }
                        context.startActivity(dialIntent)
                    }
                }
            }

            else -> Result.failure(IllegalArgumentException("Unknown call action: ${payload.action}"))
        }
    }

    @SuppressLint("MissingPermission")
    private fun silenceIncomingRinger(telecom: TelecomManager) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            runCatching { telecom.silenceRinger() }
        }
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        val updatedCall: CallStateChangedPayload? = synchronized(stateLock) {
            if (!ringerSilencedByApp && audio != null) {
                previousRingerMode = runCatching { audio.ringerMode }.getOrNull()
                previousRingVolume = runCatching { audio.getStreamVolume(AudioManager.STREAM_RING) }.getOrNull()
                ringerSilencedByApp = true
            }
            if (audio != null) {
                runCatching { audio.adjustStreamVolume(AudioManager.STREAM_RING, AudioManager.ADJUST_MUTE, 0) }
                runCatching { audio.setStreamVolume(AudioManager.STREAM_RING, 0, 0) }
                if (runCatching { audio.ringerMode }.getOrNull() == AudioManager.RINGER_MODE_NORMAL) {
                    runCatching { audio.ringerMode = AudioManager.RINGER_MODE_VIBRATE }
                }
            }
            val cur = activeCall
            if (cur != null && cur.state == "ringing" && !cur.ringerSilenced) {
                val silenced = cur.copy(ringerSilenced = true)
                activeCall = silenced
                silenced
            } else {
                null
            }
        }
        if (updatedCall != null) {
            engineProvider().sendCallStateChanged(updatedCall)
        }
    }

    private fun restoreRingerIfNeeded() {
        val (savedMode, savedVol) = synchronized(stateLock) {
            if (!ringerSilencedByApp) return
            val mode = previousRingerMode
            val vol = previousRingVolume
            ringerSilencedByApp = false
            previousRingerMode = null
            previousRingVolume = null
            mode to vol
        }
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        if (savedMode != null) {
            runCatching { audio.ringerMode = savedMode }
        }
        runCatching { audio.adjustStreamVolume(AudioManager.STREAM_RING, AudioManager.ADJUST_UNMUTE, 0) }
        if (savedVol != null && savedVol > 0) {
            runCatching { audio.setStreamVolume(AudioManager.STREAM_RING, savedVol, 0) }
        }
    }

    @SuppressLint("MissingPermission")
    private fun resolvePhoneAccountHandle(
        telecom: TelecomManager,
        subscriptionId: Int,
    ): PhoneAccountHandle? {
        if (!hasPermission(Manifest.permission.READ_PHONE_STATE)) return null
        val handles = runCatching { telecom.callCapablePhoneAccounts }.getOrNull().orEmpty()
        if (handles.isEmpty()) return null

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
            val api30Match = handles.firstOrNull { handle ->
                runCatching { tm?.getSubscriptionId(handle) == subscriptionId }.getOrDefault(false)
            }
            if (api30Match != null) return api30Match
        }

        val sm = context.getSystemService(Context.TELEPHONY_SUBSCRIPTION_SERVICE) as? SubscriptionManager
        val subInfo = runCatching { sm?.activeSubscriptionInfoList }
            .getOrNull()
            ?.firstOrNull { it.subscriptionId == subscriptionId }

        val subIdStr = subscriptionId.toString()
        handles.firstOrNull { it.id == subIdStr || it.id.contains(subIdStr) }?.let { return it }

        val iccId = subInfo?.iccId?.takeIf { it.isNotBlank() }
        if (iccId != null) {
            handles.firstOrNull {
                it.id.equals(iccId, ignoreCase = true) || it.id.contains(iccId, ignoreCase = true)
            }?.let { return it }
        }

        val slot = subInfo?.simSlotIndex ?: -1
        if (slot in handles.indices) {
            return handles[slot]
        }
        return null
    }

    private fun hasPermission(permission: String): Boolean =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    @RequiresApi(Build.VERSION_CODES.S)
    private class Api31CallStateCallback(
        private val onChanged: (Int, String?) -> Unit,
    ) : TelephonyCallback(), TelephonyCallback.CallStateListener {
        override fun onCallStateChanged(state: Int) {
            onChanged(state, null)
        }
    }
}
