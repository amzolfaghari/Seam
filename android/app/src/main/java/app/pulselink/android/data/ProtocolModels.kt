package app.pulselink.android.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject
import java.util.UUID

/**
 * Exact wire protocol definitions matching `/docs/PROTOCOL.md` and
 * `/desktop/src-tauri/src/protocol.rs`.
 */
object ProtocolConstants {
    const val PROTOCOL_VERSION: Int = 1
    const val DEFAULT_PORT: Int = 51820
    const val MDNS_SERVICE_TYPE: String = "_seam._tcp."
    const val PULSELINK_SPP_UUID: String = "8f3c6a10-4b2e-4c9d-9a71-50756c73654c"
    const val MAX_CLIPBOARD_BYTES: Int = 1024 * 1024
    const val MAX_FRAME_BYTES: Int = 4 * 1024 * 1024
}

object PacketType {
    const val AUTH = "auth"
    const val AUTH_RESULT = "auth_result"
    const val DEVICE_STATUS = "device_status"
    const val NOTIFICATION_POSTED = "notification_posted"
    const val NOTIFICATION_REMOVED = "notification_removed"
    const val NOTIFICATION_REPLY = "notification_reply"
    const val NOTIFICATION_DISMISS = "notification_dismiss"
    const val CLIPBOARD_UPDATE = "clipboard_update"
    const val CALL_STATE_CHANGED = "call_state_changed"
    const val CALL_LOG_RESPONSE = "call_log_response"
    const val CONTACTS_RESPONSE = "contacts_response"
    const val CALL_ACTION = "call_action"
    const val CALL_LOG_REQUEST = "call_log_request"
    const val CONTACTS_REQUEST = "contacts_request"
    const val SMS_THREADS_REQUEST = "sms_threads_request"
    const val SMS_MESSAGES_REQUEST = "sms_messages_request"
    const val SMS_SEND = "sms_send"
    const val SMS_THREADS_RESPONSE = "sms_threads_response"
    const val SMS_MESSAGES_RESPONSE = "sms_messages_response"
    const val SMS_SEND_RESULT = "sms_send_result"
    const val SMS_UPDATED = "sms_updated"
    const val FILE_OFFER = "file_offer"
    const val FILE_UPLOAD_INIT = "file_upload_init"
    const val FILE_PROGRESS = "file_progress"
    const val FILE_COMPLETE = "file_complete"
    const val FILE_CANCEL = "file_cancel"
    const val PING = "ping"
    const val PONG = "pong"
    const val ERROR = "error"
}

object CloseCodes {
    const val NORMAL = 1000
    const val REPLACED = 4000
    const val AUTH_TIMEOUT = 4001
    const val MALFORMED = 4002
    const val INVALID_TOKEN = 4003
    const val UNSUPPORTED_VERSION = 4004
    const val TOKEN_REVOKED = 4005
}

val PulseJson: Json = Json {
    ignoreUnknownKeys = true
    encodeDefaults = true
    explicitNulls = false
}

@Serializable
data class PacketEnvelope(
    val v: Int = ProtocolConstants.PROTOCOL_VERSION,
    @SerialName("type")
    val kind: String,
    val id: String = UUID.randomUUID().toString(),
    val ts: Long = System.currentTimeMillis(),
    val payload: JsonObject = JsonObject(emptyMap()),
) {
    fun toJsonString(): String = PulseJson.encodeToString(this)

    inline fun <reified T> parsePayload(): T =
        PulseJson.decodeFromJsonElement(payload)

    companion object {
        inline fun <reified T> create(kind: String, payloadObj: T): PacketEnvelope {
            val jsonObj = PulseJson.encodeToJsonElement(payloadObj).jsonObject
            return PacketEnvelope(
                v = ProtocolConstants.PROTOCOL_VERSION,
                kind = kind,
                id = UUID.randomUUID().toString(),
                ts = System.currentTimeMillis(),
                payload = jsonObj,
            )
        }
    }
}

/**
 * QR Pairing payload rendered by desktop (`PROTOCOL.md` §2.1 & `protocol.rs` QrPayload).
 */
@Serializable
data class QrPairingPayload(
    val pl: Int = ProtocolConstants.PROTOCOL_VERSION,
    val host: String,
    val alt: List<String> = emptyList(),
    val port: Int = ProtocolConstants.DEFAULT_PORT,
    val token: String,
    val name: String = "Seam Desktop",
    val id: String = "",
    val bt: String? = null,
)

@Serializable
data class AuthPayload(
    val token: String,
    val deviceId: String,
    val deviceName: String,
    val model: String? = null,
    val platform: String = "android",
    val osVersion: String? = null,
    val appVersion: String? = "0.1.0",
    val protocolVersion: Int = ProtocolConstants.PROTOCOL_VERSION,
    val transport: String = "wifi",
)

@Serializable
data class AuthResultPayload(
    val ok: Boolean,
    val reason: String? = null,
    val desktopId: String = "",
    val desktopName: String = "",
    val os: String = "",
    val protocolVersion: Int = ProtocolConstants.PROTOCOL_VERSION,
)

@Serializable
data class BatteryInfo(
    val level: Int,
    val charging: Boolean,
)

@Serializable
data class NetworkInfo(
    @SerialName("type")
    val kind: String,
    val ssid: String? = null,
    val signal: Int? = null,
)

@Serializable
data class DeviceStatusPayload(
    val battery: BatteryInfo,
    val network: NetworkInfo? = null,
    val sims: List<SimInfoPayload> = emptyList(),
)

@Serializable
data class NotificationPostedPayload(
    val key: String,
    val packageName: String,
    val appName: String,
    val title: String = "",
    val text: String = "",
    val bigText: String? = null,
    val subText: String? = null,
    val postedAt: Long = System.currentTimeMillis(),
    val canReply: Boolean = false,
    val isOngoing: Boolean = false,
    val category: String? = null,
    val iconBase64: String? = null,
)

@Serializable
data class NotificationKeyPayload(
    val key: String,
)

@Serializable
data class NotificationReplyPayload(
    val key: String,
    val text: String,
)

@Serializable
data class ClipboardUpdatePayload(
    val text: String,
    val source: String = "phone",
    val autoCopy: Boolean = false,
)

@Serializable
data class PingPayload(
    val nonce: JsonElement? = null,
)

@Serializable
data class ErrorPayload(
    val code: String,
    val message: String? = null,
    @SerialName("ref")
    val reference: String? = null,
)

@Serializable
data class CallStateChangedPayload(
    val callId: String,
    val state: String,
    val direction: String,
    val phoneNumber: String,
    val contactName: String? = null,
    val photoBase64: String? = null,
    val startedAt: Long,
    val connectedAt: Long? = null,
    val ringerSilenced: Boolean = false,
)

@Serializable
data class CallActionPayload(
    val action: String,
    val phoneNumber: String? = null,
    val subscriptionId: Int? = null,
)

@Serializable
data class CallLogRequestPayload(
    val requestId: String,
    val limit: Int = 100,
)

@Serializable
data class CallLogItemPayload(
    val id: String,
    val phoneNumber: String,
    val contactName: String? = null,
    val callType: String,
    val timestamp: Long,
    val durationSec: Long,
)

@Serializable
data class CallLogResponsePayload(
    val requestId: String,
    val items: List<CallLogItemPayload>,
)

@Serializable
data class ContactsRequestPayload(
    val requestId: String,
)

@Serializable
data class ContactPhonePayload(
    val number: String,
    val label: String,
)

@Serializable
data class ContactItemPayload(
    val id: String,
    val displayName: String,
    val starred: Boolean = false,
    val phones: List<ContactPhonePayload>,
)

@Serializable
data class ContactsResponsePayload(
    val requestId: String,
    val items: List<ContactItemPayload>,
)

@Serializable
data class SmsThreadsRequestPayload(
    val requestId: String,
    val limit: Int = 50,
)

@Serializable
data class SmsMessagesRequestPayload(
    val requestId: String,
    val threadId: String,
    val address: String? = null,
    val limit: Int = 100,
)

@Serializable
data class SmsSendPayload(
    val requestId: String,
    val address: String,
    val body: String,
    val subscriptionId: Int? = null,
)

@Serializable
data class SimInfoPayload(
    val subscriptionId: Int,
    val displayName: String,
    val slotIndex: Int,
)

@Serializable
data class SmsThreadSummaryPayload(
    val threadId: String,
    val address: String,
    val contactName: String? = null,
    val snippet: String,
    val timestamp: Long,
    val unreadCount: Int,
    val messageCount: Int,
)

@Serializable
data class SmsThreadsResponsePayload(
    val requestId: String,
    val sims: List<SimInfoPayload>,
    val threads: List<SmsThreadSummaryPayload>,
)

@Serializable
data class SmsMessagePayload(
    val id: String,
    val threadId: String,
    val address: String,
    val body: String,
    val timestamp: Long,
    val direction: String,
    val status: String,
    val read: Boolean,
)

@Serializable
data class SmsMessagesResponsePayload(
    val requestId: String,
    val threadId: String,
    val address: String,
    val contactName: String? = null,
    val messages: List<SmsMessagePayload>,
)

@Serializable
data class SmsSendResultPayload(
    val requestId: String,
    val success: Boolean,
    val threadId: String? = null,
    val messageId: String? = null,
    val error: String? = null,
)

@Serializable
data class SmsUpdatedPayload(
    val threadId: String,
    val address: String,
    val contactName: String? = null,
    val latestMessage: SmsMessagePayload,
)

@Serializable
data class FileOfferPayload(
    val transferId: String,
    val fileName: String,
    val mimeType: String,
    val sizeBytes: Long,
)

@Serializable
data class FileUploadInitPayload(
    val transferId: String,
    val fileName: String,
    val mimeType: String,
    val sizeBytes: Long,
)

@Serializable
data class FileProgressPayload(
    val transferId: String,
    val bytesTransferred: Long,
    val totalBytes: Long,
)

@Serializable
data class FileCompletePayload(
    val transferId: String,
    val success: Boolean,
    val savedLocation: String? = null,
    val error: String? = null,
)

@Serializable
data class FileCancelPayload(
    val transferId: String,
)
