package app.pulselink.android.service

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.database.ContentObserver
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Telephony
import android.telephony.PhoneNumberUtils
import android.telephony.SmsManager
import android.telephony.SubscriptionManager
import androidx.core.content.ContextCompat
import app.pulselink.android.data.SimInfoPayload
import app.pulselink.android.data.SmsMessagePayload
import app.pulselink.android.data.SmsMessagesResponsePayload
import app.pulselink.android.data.SmsSendPayload
import app.pulselink.android.data.SmsSendResultPayload
import app.pulselink.android.data.SmsThreadSummaryPayload
import app.pulselink.android.data.SmsUpdatedPayload
import app.pulselink.android.network.PulseLinkEngine
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import java.util.concurrent.atomic.AtomicInteger

/**
 * Queries Android `Telephony.Sms` conversations & messages, reads active SIM
 * subscriptions, dispatches single/multipart SMS with delivery callbacks, and
 * pushes real-time `sms_updated` events via a debounced `ContentObserver`.
 */
class SmsSyncManager(
    private val context: Context,
    private val contactsRepository: ContactsAndCallsRepository,
    private val engineProvider: () -> PulseLinkEngine,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val piSeq = AtomicInteger(5000)

    @Volatile
    private var observerRegistered = false

    @Volatile
    private var lastSeenSmsId: Long = 0L

    private var debounceJob: Job? = null

    private val smsObserver = object : ContentObserver(Handler(Looper.getMainLooper())) {
        override fun onChange(selfChange: Boolean) {
            onChange(selfChange, null)
        }

        override fun onChange(selfChange: Boolean, uri: Uri?) {
            debounceJob?.cancel()
            debounceJob = scope.launch {
                delay(500L)
                checkForNewMessages()
            }
        }
    }

    fun hasReadSmsPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.READ_SMS) ==
            PackageManager.PERMISSION_GRANTED

    fun hasSendSmsPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.SEND_SMS) ==
            PackageManager.PERMISSION_GRANTED

    fun hasPhoneStatePermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.READ_PHONE_STATE) ==
            PackageManager.PERMISSION_GRANTED

    fun startMonitoring() {
        ensureObserverRegistered()
    }

    fun ensureObserverRegistered() {
        if (observerRegistered || !hasReadSmsPermission()) return
        scope.launch {
            if (observerRegistered || !hasReadSmsPermission()) return@launch
            lastSeenSmsId = queryHighestSmsId()
            runCatching {
                context.contentResolver.registerContentObserver(
                    Telephony.Sms.CONTENT_URI,
                    true,
                    smsObserver,
                )
                observerRegistered = true
            }
        }
    }

    fun stopMonitoring() {
        debounceJob?.cancel()
        debounceJob = null
        if (observerRegistered) {
            runCatching { context.contentResolver.unregisterContentObserver(smsObserver) }
            observerRegistered = false
        }
    }

    @SuppressLint("MissingPermission")
    fun loadActiveSims(): List<SimInfoPayload> {
        if (!hasPhoneStatePermission()) return emptyList()
        return runCatching {
            val sm = context.getSystemService(Context.TELEPHONY_SUBSCRIPTION_SERVICE) as? SubscriptionManager
                ?: return@runCatching emptyList()
            val list = sm.activeSubscriptionInfoList ?: return@runCatching emptyList()
            list.sortedBy { it.simSlotIndex }
                .map { info ->
                    val rawName = info.displayName?.toString()?.trim()
                        ?.takeIf { it.isNotEmpty() }
                        ?: info.carrierName?.toString()?.trim()?.takeIf { it.isNotEmpty() }
                        ?: "SIM ${info.simSlotIndex + 1}"
                    SimInfoPayload(
                        subscriptionId = info.subscriptionId,
                        displayName = rawName,
                        slotIndex = info.simSlotIndex,
                    )
                }
        }.getOrElse { emptyList() }
    }

    fun loadThreads(limit: Int = 50): Result<Pair<List<SimInfoPayload>, List<SmsThreadSummaryPayload>>> {
        if (!hasReadSmsPermission()) {
            return Result.failure(
                PermissionDeniedException(
                    code = "permission_denied",
                    message = "SMS permission (READ_SMS) is not granted on the phone.",
                ),
            )
        }

        val safeLimit = limit.coerceIn(1, 200)
        return runCatching {
            data class ThreadAcc(
                val threadId: String,
                var address: String,
                var snippet: String,
                var timestamp: Long,
                var unreadCount: Int,
                var messageCount: Int,
            )

            val grouped = LinkedHashMap<String, ThreadAcc>()
            val projection = arrayOf(
                Telephony.Sms._ID,
                Telephony.Sms.THREAD_ID,
                Telephony.Sms.ADDRESS,
                Telephony.Sms.BODY,
                Telephony.Sms.DATE,
                Telephony.Sms.TYPE,
                Telephony.Sms.READ,
            )

            context.contentResolver.query(
                Telephony.Sms.CONTENT_URI,
                projection,
                null,
                null,
                "${Telephony.Sms.DATE} DESC",
            )?.use { cursor ->
                val threadIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.THREAD_ID)
                val addrIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
                val bodyIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.BODY)
                val dateIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.DATE)
                val typeIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.TYPE)
                val readIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.READ)

                var scanned = 0
                while (cursor.moveToNext() && scanned < 6000) {
                    scanned++
                    val type = cursor.getInt(typeIdx)
                    if (type == Telephony.Sms.MESSAGE_TYPE_DRAFT) continue

                    val rawThreadId = cursor.getString(threadIdx)?.trim()
                    val address = cursor.getString(addrIdx)?.trim().orEmpty()
                    val threadKey = rawThreadId?.takeIf { it.isNotEmpty() && it != "0" } ?: address
                    if (threadKey.isEmpty()) continue

                    val body = cursor.getString(bodyIdx)?.trim().orEmpty()
                    val timestamp = cursor.getLong(dateIdx)
                    val read = cursor.getInt(readIdx) == 1
                    val isUnread = type == Telephony.Sms.MESSAGE_TYPE_INBOX && !read

                    val acc = grouped[threadKey]
                    if (acc == null) {
                        if (grouped.size >= safeLimit * 3) {
                            // Keep accumulating known threads without unbounded map growth.
                            continue
                        }
                        grouped[threadKey] = ThreadAcc(
                            threadId = threadKey,
                            address = address,
                            snippet = body.replace('\n', ' '),
                            timestamp = timestamp,
                            unreadCount = if (isUnread) 1 else 0,
                            messageCount = 1,
                        )
                    } else {
                        if (acc.address.isBlank() && address.isNotBlank()) {
                            acc.address = address
                        }
                        acc.messageCount += 1
                        if (isUnread) acc.unreadCount += 1
                    }
                }
            }

            val canContacts = contactsRepository.hasContactsPermission()
            val nameCache = HashMap<String, String?>()

            val threads = grouped.values
                .sortedByDescending { it.timestamp }
                .take(safeLimit)
                .map { t ->
                    val resolvedName = if (canContacts && t.address.isNotBlank()) {
                        nameCache.getOrPut(t.address) {
                            contactsRepository.lookupCallerName(t.address)
                        }
                    } else {
                        null
                    }
                    SmsThreadSummaryPayload(
                        threadId = t.threadId,
                        address = t.address,
                        contactName = resolvedName,
                        snippet = t.snippet,
                        timestamp = t.timestamp,
                        unreadCount = t.unreadCount,
                        messageCount = t.messageCount,
                    )
                }

            Pair(loadActiveSims(), threads)
        }
    }

    fun loadMessages(
        threadId: String,
        address: String?,
        limit: Int = 100,
    ): Result<SmsMessagesResponsePayload> {
        if (!hasReadSmsPermission()) {
            return Result.failure(
                PermissionDeniedException(
                    code = "permission_denied",
                    message = "SMS permission (READ_SMS) is not granted on the phone.",
                ),
            )
        }

        val safeLimit = limit.coerceIn(1, 300)
        return runCatching {
            val cleanThreadId = threadId.trim()
            val cleanAddress = address?.trim().orEmpty()
            val items = ArrayList<SmsMessagePayload>(minOf(safeLimit, 64))
            var resolvedThreadId = cleanThreadId
            var resolvedAddress = cleanAddress

            val projection = arrayOf(
                Telephony.Sms._ID,
                Telephony.Sms.THREAD_ID,
                Telephony.Sms.ADDRESS,
                Telephony.Sms.BODY,
                Telephony.Sms.DATE,
                Telephony.Sms.TYPE,
                Telephony.Sms.READ,
            )

            val queryByThread = cleanThreadId.isNotEmpty() && cleanThreadId.all { it.isDigit() }
            val selection = if (queryByThread) "${Telephony.Sms.THREAD_ID} = ?" else null
            val selectionArgs = if (queryByThread) arrayOf(cleanThreadId) else null

            context.contentResolver.query(
                Telephony.Sms.CONTENT_URI,
                projection,
                selection,
                selectionArgs,
                "${Telephony.Sms.DATE} DESC",
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndexOrThrow(Telephony.Sms._ID)
                val tIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.THREAD_ID)
                val addrIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
                val bodyIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.BODY)
                val dateIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.DATE)
                val typeIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.TYPE)
                val readIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.READ)

                var scanned = 0
                while (cursor.moveToNext() && items.size < safeLimit) {
                    scanned++
                    if (!queryByThread && scanned > 4000) break

                    val type = cursor.getInt(typeIdx)
                    if (type == Telephony.Sms.MESSAGE_TYPE_DRAFT) continue

                    val rowAddress = cursor.getString(addrIdx)?.trim().orEmpty()
                    if (!queryByThread) {
                        if (cleanAddress.isEmpty() || !PhoneNumberUtils.compare(rowAddress, cleanAddress)) {
                            continue
                        }
                    }

                    val rowThread = cursor.getString(tIdx)?.trim().orEmpty().ifEmpty { cleanThreadId }
                    if (resolvedThreadId.isEmpty() && rowThread.isNotEmpty()) {
                        resolvedThreadId = rowThread
                    }
                    if (resolvedAddress.isEmpty() && rowAddress.isNotEmpty()) {
                        resolvedAddress = rowAddress
                    }

                    val (dir, status) = mapSmsType(type)
                    items += SmsMessagePayload(
                        id = cursor.getString(idIdx) ?: cursor.position.toString(),
                        threadId = rowThread,
                        address = rowAddress.ifEmpty { resolvedAddress },
                        body = cursor.getString(bodyIdx).orEmpty(),
                        timestamp = cursor.getLong(dateIdx),
                        direction = dir,
                        status = status,
                        read = cursor.getInt(readIdx) == 1,
                    )
                }
            }

            items.reverse()
            val contactName = if (resolvedAddress.isNotEmpty()) {
                contactsRepository.lookupCallerName(resolvedAddress)
            } else {
                null
            }

            SmsMessagesResponsePayload(
                requestId = "",
                threadId = resolvedThreadId,
                address = resolvedAddress,
                contactName = contactName,
                messages = items,
            )
        }
    }

    suspend fun sendSms(req: SmsSendPayload): Result<SmsSendResultPayload> {
        if (!hasSendSmsPermission()) {
            return Result.failure(
                PermissionDeniedException(
                    code = "permission_denied",
                    message = "SMS send permission (SEND_SMS) is not granted on the phone.",
                ),
            )
        }

        val targetAddress = req.address.trim()
        if (targetAddress.isEmpty() || req.body.isEmpty()) {
            return Result.success(
                SmsSendResultPayload(
                    requestId = req.requestId,
                    success = false,
                    error = "Recipient address or SMS body is empty",
                ),
            )
        }

        val smsManager = resolveSmsManager(req.subscriptionId)
            ?: return Result.success(
                SmsSendResultPayload(
                    requestId = req.requestId,
                    success = false,
                    error = "SmsManager unavailable on this device",
                ),
            )

        val parts = smsManager.divideMessage(req.body)
        if (parts.isNullOrEmpty()) {
            return Result.success(
                SmsSendResultPayload(
                    requestId = req.requestId,
                    success = false,
                    error = "Failed to encode SMS parts",
                ),
            )
        }

        val action = "app.pulselink.android.SMS_SENT.${req.requestId}"
        val expectedParts = parts.size
        val remaining = AtomicInteger(expectedParts)
        val completion = CompletableDeferred<Int>()

        val receiver = object : BroadcastReceiver() {
            @Volatile
            private var firstFailureCode: Int? = null

            override fun onReceive(ctx: Context?, intent: Intent?) {
                val code = resultCode
                if (code != Activity.RESULT_OK && firstFailureCode == null) {
                    firstFailureCode = code
                }
                if (remaining.decrementAndGet() <= 0 && !completion.isCompleted) {
                    completion.complete(firstFailureCode ?: Activity.RESULT_OK)
                }
            }
        }

        return try {
            ContextCompat.registerReceiver(
                context,
                receiver,
                IntentFilter(action),
                ContextCompat.RECEIVER_NOT_EXPORTED,
            )

            val sentIntents = ArrayList<PendingIntent>(expectedParts)
            for (i in 0 until expectedParts) {
                val intent = Intent(action).setPackage(context.packageName)
                sentIntents += PendingIntent.getBroadcast(
                    context,
                    piSeq.incrementAndGet(),
                    intent,
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_ONE_SHOT,
                )
            }

            if (expectedParts > 1) {
                smsManager.sendMultipartTextMessage(targetAddress, null, parts, sentIntents, null)
            } else {
                smsManager.sendTextMessage(targetAddress, null, parts[0], sentIntents[0], null)
            }

            val resultCode = withTimeoutOrNull(20_000L) { completion.await() }
            when (resultCode) {
                null -> Result.success(
                    SmsSendResultPayload(
                        requestId = req.requestId,
                        success = false,
                        error = "Timed out waiting for carrier confirmation",
                    ),
                )
                Activity.RESULT_OK -> {
                    val (tid, mid) = findLatestOutgoingIds(targetAddress)
                    Result.success(
                        SmsSendResultPayload(
                            requestId = req.requestId,
                            success = true,
                            threadId = tid,
                            messageId = mid,
                        ),
                    )
                }
                else -> Result.success(
                    SmsSendResultPayload(
                        requestId = req.requestId,
                        success = false,
                        error = describeSmsError(resultCode),
                    ),
                )
            }
        } catch (t: Throwable) {
            Result.success(
                SmsSendResultPayload(
                    requestId = req.requestId,
                    success = false,
                    error = t.message ?: "Failed to dispatch SMS",
                ),
            )
        } finally {
            runCatching { context.unregisterReceiver(receiver) }
        }
    }

    @Suppress("DEPRECATION")
    private fun resolveSmsManager(subscriptionId: Int?): SmsManager? {
        val base = context.getSystemService(SmsManager::class.java) ?: return null
        if (subscriptionId == null) return base
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            base.createForSubscriptionId(subscriptionId)
        } else {
            runCatching { SmsManager.getSmsManagerForSubscriptionId(subscriptionId) }.getOrNull() ?: base
        }
    }

    private fun checkForNewMessages() {
        if (!hasReadSmsPermission()) return
        val engine = engineProvider()
        if (!engine.isConnected()) return

        runCatching {
            val prevId = lastSeenSmsId
            val projection = arrayOf(
                Telephony.Sms._ID,
                Telephony.Sms.THREAD_ID,
                Telephony.Sms.ADDRESS,
                Telephony.Sms.BODY,
                Telephony.Sms.DATE,
                Telephony.Sms.TYPE,
                Telephony.Sms.READ,
            )

            val fresh = ArrayList<SmsMessagePayload>()
            var maxSeen = prevId

            context.contentResolver.query(
                Telephony.Sms.CONTENT_URI,
                projection,
                "${Telephony.Sms._ID} > ?",
                arrayOf(prevId.toString()),
                "${Telephony.Sms._ID} ASC",
            )?.use { cursor ->
                val idIdx = cursor.getColumnIndexOrThrow(Telephony.Sms._ID)
                val tIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.THREAD_ID)
                val addrIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
                val bodyIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.BODY)
                val dateIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.DATE)
                val typeIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.TYPE)
                val readIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.READ)

                while (cursor.moveToNext() && fresh.size < 15) {
                    val rowId = cursor.getLong(idIdx)
                    if (rowId > maxSeen) maxSeen = rowId

                    val type = cursor.getInt(typeIdx)
                    if (type == Telephony.Sms.MESSAGE_TYPE_DRAFT) continue

                    val address = cursor.getString(addrIdx)?.trim().orEmpty()
                    val threadId = cursor.getString(tIdx)?.trim().orEmpty().ifEmpty { address }
                    val (dir, status) = mapSmsType(type)

                    fresh += SmsMessagePayload(
                        id = rowId.toString(),
                        threadId = threadId,
                        address = address,
                        body = cursor.getString(bodyIdx).orEmpty(),
                        timestamp = cursor.getLong(dateIdx),
                        direction = dir,
                        status = status,
                        read = cursor.getInt(readIdx) == 1,
                    )
                }
            }

            if (maxSeen > prevId) {
                lastSeenSmsId = maxSeen
            }
            for (msg in fresh) {
                val contactName = if (msg.address.isNotBlank()) {
                    contactsRepository.lookupCallerName(msg.address)
                } else {
                    null
                }
                engine.sendSmsUpdated(
                    SmsUpdatedPayload(
                        threadId = msg.threadId,
                        address = msg.address,
                        contactName = contactName,
                        latestMessage = msg,
                    ),
                )
            }
        }
    }

    private fun queryHighestSmsId(): Long {
        if (!hasReadSmsPermission()) return 0L
        return runCatching {
            context.contentResolver.query(
                Telephony.Sms.CONTENT_URI,
                arrayOf(Telephony.Sms._ID),
                null,
                null,
                "${Telephony.Sms._ID} DESC",
            )?.use { cursor ->
                if (cursor.moveToFirst()) cursor.getLong(0) else 0L
            } ?: 0L
        }.getOrElse { 0L }
    }

    private fun findLatestOutgoingIds(address: String): Pair<String?, String?> {
        if (!hasReadSmsPermission()) return Pair(null, null)
        return runCatching {
            context.contentResolver.query(
                Telephony.Sms.CONTENT_URI,
                arrayOf(Telephony.Sms._ID, Telephony.Sms.THREAD_ID, Telephony.Sms.ADDRESS),
                "${Telephony.Sms.TYPE} != ?",
                arrayOf(Telephony.Sms.MESSAGE_TYPE_INBOX.toString()),
                "${Telephony.Sms.DATE} DESC",
            )?.use { cursor ->
                var checked = 0
                while (cursor.moveToNext() && checked < 25) {
                    checked++
                    val rowAddr = cursor.getString(2).orEmpty()
                    if (PhoneNumberUtils.compare(rowAddr, address)) {
                        return@runCatching Pair(cursor.getString(1), cursor.getString(0))
                    }
                }
                Pair(null, null)
            } ?: Pair(null, null)
        }.getOrElse { Pair(null, null) }
    }

    private fun mapSmsType(type: Int): Pair<String, String> = when (type) {
        Telephony.Sms.MESSAGE_TYPE_INBOX -> "incoming" to "received"
        Telephony.Sms.MESSAGE_TYPE_OUTBOX,
        Telephony.Sms.MESSAGE_TYPE_QUEUED,
        -> "outgoing" to "sending"
        Telephony.Sms.MESSAGE_TYPE_FAILED -> "outgoing" to "failed"
        else -> "outgoing" to "sent"
    }

    private fun describeSmsError(code: Int): String = when (code) {
        SmsManager.RESULT_ERROR_GENERIC_FAILURE -> "Carrier reported generic send failure (code 1)"
        SmsManager.RESULT_ERROR_RADIO_OFF -> "Cellular radio is turned off"
        SmsManager.RESULT_ERROR_NULL_PDU -> "Invalid SMS PDU"
        SmsManager.RESULT_ERROR_NO_SERVICE -> "No cellular service available"
        SmsManager.RESULT_ERROR_LIMIT_EXCEEDED -> "SMS send rate limit exceeded"
        else -> "Failed to send SMS (error $code)"
    }
}
