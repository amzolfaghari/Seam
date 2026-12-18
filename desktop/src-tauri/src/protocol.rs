//! Wire types for the Seam protocol. See `docs/PROTOCOL.md`.

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const PROTOCOL_VERSION: u32 = 1;
pub const MDNS_SERVICE_TYPE: &str = "_seam._tcp.local.";
pub const PULSELINK_SPP_UUID: &str = "8f3c6a10-4b2e-4c9d-9a71-50756c73654c";

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum ActiveTransport {
    #[default]
    Wifi,
    Usb,
    Bluetooth,
}

impl ActiveTransport {
    pub fn label(self) -> &'static str {
        match self {
            Self::Wifi => "Wi-Fi",
            Self::Usb => "USB",
            Self::Bluetooth => "Bluetooth",
        }
    }
}

/// Packet type identifiers (`envelope.type`).
pub mod kind {
    pub const AUTH: &str = "auth";
    pub const AUTH_RESULT: &str = "auth_result";
    pub const DEVICE_STATUS: &str = "device_status";
    pub const NOTIFICATION_POSTED: &str = "notification_posted";
    pub const NOTIFICATION_REMOVED: &str = "notification_removed";
    pub const NOTIFICATION_REPLY: &str = "notification_reply";
    pub const NOTIFICATION_DISMISS: &str = "notification_dismiss";
    pub const CLIPBOARD_UPDATE: &str = "clipboard_update";
    pub const CALL_STATE_CHANGED: &str = "call_state_changed";
    pub const CALL_LOG_RESPONSE: &str = "call_log_response";
    pub const CONTACTS_RESPONSE: &str = "contacts_response";
    pub const CALL_ACTION: &str = "call_action";
    pub const CALL_LOG_REQUEST: &str = "call_log_request";
    pub const CONTACTS_REQUEST: &str = "contacts_request";
    pub const SMS_THREADS_REQUEST: &str = "sms_threads_request";
    pub const SMS_MESSAGES_REQUEST: &str = "sms_messages_request";
    pub const SMS_SEND: &str = "sms_send";
    pub const SMS_THREADS_RESPONSE: &str = "sms_threads_response";
    pub const SMS_MESSAGES_RESPONSE: &str = "sms_messages_response";
    pub const SMS_SEND_RESULT: &str = "sms_send_result";
    pub const SMS_UPDATED: &str = "sms_updated";
    pub const FILE_OFFER: &str = "file_offer";
    pub const FILE_UPLOAD_INIT: &str = "file_upload_init";
    pub const FILE_PROGRESS: &str = "file_progress";
    pub const FILE_COMPLETE: &str = "file_complete";
    pub const FILE_CANCEL: &str = "file_cancel";
    pub const PING: &str = "ping";
    pub const PONG: &str = "pong";
    pub const ERROR: &str = "error";
}

/// WebSocket close codes (PROTOCOL.md §1).
pub mod close_code {
    pub const NORMAL: u16 = 1000;
    pub const REPLACED: u16 = 4000;
    pub const AUTH_TIMEOUT: u16 = 4001;
    pub const MALFORMED: u16 = 4002;
    pub const INVALID_TOKEN: u16 = 4003;
    pub const UNSUPPORTED_VERSION: u16 = 4004;
    pub const TOKEN_REVOKED: u16 = 4005;
}

pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or_default()
}

/// Generic envelope. The payload is kept as raw JSON so unknown packet
/// types / fields are forward compatible.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Envelope {
    #[serde(default = "default_version")]
    pub v: u32,
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub ts: i64,
    #[serde(default = "empty_object")]
    pub payload: Value,
}

fn default_version() -> u32 {
    PROTOCOL_VERSION
}

fn empty_object() -> Value {
    Value::Object(Default::default())
}

impl Envelope {
    pub fn new(kind: &str, payload: impl Serialize) -> Self {
        Self {
            v: PROTOCOL_VERSION,
            kind: kind.to_string(),
            id: uuid::Uuid::new_v4().to_string(),
            ts: now_ms(),
            payload: serde_json::to_value(payload).unwrap_or_else(|_| empty_object()),
        }
    }

    pub fn to_json(&self) -> String {
        serde_json::to_string(self).unwrap_or_default()
    }

    pub fn parse_payload<T: for<'de> Deserialize<'de>>(&self) -> Result<T, String> {
        serde_json::from_value(self.payload.clone())
            .map_err(|e| format!("invalid `{}` payload: {e}", self.kind))
    }
}

// ───────────────────────────── Payloads ─────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthPayload {
    pub token: String,
    pub device_id: String,
    pub device_name: String,
    #[serde(default)]
    pub model: Option<String>,
    #[serde(default = "default_platform")]
    pub platform: String,
    #[serde(default)]
    pub os_version: Option<String>,
    #[serde(default)]
    pub app_version: Option<String>,
    #[serde(default = "default_version")]
    pub protocol_version: u32,
    #[serde(default)]
    pub transport: Option<String>,
}

fn default_platform() -> String {
    "android".into()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthResultPayload {
    pub ok: bool,
    pub reason: Option<String>,
    pub desktop_id: String,
    pub desktop_name: String,
    pub os: String,
    pub protocol_version: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BatteryInfo {
    pub level: u8,
    pub charging: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NetworkInfo {
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default)]
    pub ssid: Option<String>,
    #[serde(default)]
    pub signal: Option<u8>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DeviceStatusPayload {
    pub battery: BatteryInfo,
    #[serde(default)]
    pub network: Option<NetworkInfo>,
    #[serde(default)]
    pub sims: Vec<SimInfoPayload>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationPostedPayload {
    pub key: String,
    pub package_name: String,
    pub app_name: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub big_text: Option<String>,
    #[serde(default)]
    pub sub_text: Option<String>,
    #[serde(default)]
    pub posted_at: i64,
    #[serde(default)]
    pub can_reply: bool,
    #[serde(default)]
    pub is_ongoing: bool,
    #[serde(default)]
    pub category: Option<String>,
    #[serde(default)]
    pub icon_base64: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationKeyPayload {
    pub key: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationReplyPayload {
    pub key: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardUpdatePayload {
    pub text: String,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub auto_copy: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PingPayload {
    #[serde(default)]
    pub nonce: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorPayload {
    pub code: String,
    #[serde(default)]
    pub message: Option<String>,
    #[serde(default, rename = "ref")]
    pub reference: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CallStateChangedPayload {
    pub call_id: String,
    pub state: String,
    pub direction: String,
    #[serde(default)]
    pub phone_number: String,
    #[serde(default)]
    pub contact_name: Option<String>,
    #[serde(default)]
    pub photo_base64: Option<String>,
    #[serde(default)]
    pub started_at: i64,
    #[serde(default)]
    pub connected_at: Option<i64>,
    #[serde(default)]
    pub ringer_silenced: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CallActionPayload {
    pub action: String,
    #[serde(default)]
    pub phone_number: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subscription_id: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CallLogRequestPayload {
    pub request_id: String,
    #[serde(default)]
    pub limit: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CallLogEntryPayload {
    pub id: String,
    #[serde(default)]
    pub phone_number: String,
    #[serde(default)]
    pub contact_name: Option<String>,
    pub call_type: String,
    #[serde(default)]
    pub timestamp: i64,
    #[serde(default)]
    pub duration_sec: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CallLogResponsePayload {
    pub request_id: String,
    #[serde(default)]
    pub items: Vec<CallLogEntryPayload>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContactsRequestPayload {
    pub request_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContactPhonePayload {
    pub number: String,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContactItemPayload {
    pub id: String,
    pub display_name: String,
    #[serde(default)]
    pub starred: bool,
    #[serde(default)]
    pub phones: Vec<ContactPhonePayload>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContactsResponsePayload {
    pub request_id: String,
    #[serde(default)]
    pub items: Vec<ContactItemPayload>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmsThreadsRequestPayload {
    pub request_id: String,
    #[serde(default)]
    pub limit: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmsMessagesRequestPayload {
    pub request_id: String,
    pub thread_id: String,
    #[serde(default)]
    pub address: Option<String>,
    #[serde(default)]
    pub limit: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmsSendPayload {
    pub request_id: String,
    pub address: String,
    pub body: String,
    #[serde(default)]
    pub subscription_id: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SimInfoPayload {
    pub subscription_id: i32,
    pub display_name: String,
    pub slot_index: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmsThreadSummaryPayload {
    pub thread_id: String,
    pub address: String,
    #[serde(default)]
    pub contact_name: Option<String>,
    #[serde(default)]
    pub snippet: String,
    #[serde(default)]
    pub timestamp: i64,
    #[serde(default)]
    pub unread_count: u32,
    #[serde(default)]
    pub message_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmsThreadsResponsePayload {
    pub request_id: String,
    #[serde(default)]
    pub sims: Vec<SimInfoPayload>,
    #[serde(default)]
    pub threads: Vec<SmsThreadSummaryPayload>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmsMessagePayload {
    pub id: String,
    pub thread_id: String,
    pub address: String,
    #[serde(default)]
    pub body: String,
    #[serde(default)]
    pub timestamp: i64,
    pub direction: String,
    pub status: String,
    #[serde(default)]
    pub read: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmsMessagesResponsePayload {
    pub request_id: String,
    pub thread_id: String,
    #[serde(default)]
    pub address: String,
    #[serde(default)]
    pub contact_name: Option<String>,
    #[serde(default)]
    pub messages: Vec<SmsMessagePayload>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmsSendResultPayload {
    pub request_id: String,
    pub success: bool,
    #[serde(default)]
    pub thread_id: Option<String>,
    #[serde(default)]
    pub message_id: Option<String>,
    #[serde(default)]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmsUpdatedPayload {
    pub thread_id: String,
    pub address: String,
    #[serde(default)]
    pub contact_name: Option<String>,
    pub latest_message: SmsMessagePayload,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileOfferPayload {
    pub transfer_id: String,
    pub file_name: String,
    pub mime_type: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileUploadInitPayload {
    pub transfer_id: String,
    pub file_name: String,
    pub mime_type: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileProgressPayload {
    pub transfer_id: String,
    pub bytes_transferred: u64,
    pub total_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileCompletePayload {
    pub transfer_id: String,
    pub success: bool,
    #[serde(default)]
    pub saved_location: Option<String>,
    #[serde(default)]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileCancelPayload {
    pub transfer_id: String,
}

/// QR payload (PROTOCOL.md §2.1).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QrPayload {
    pub pl: u32,
    pub host: String,
    #[serde(skip_serializing_if = "Vec::is_empty", default)]
    pub alt: Vec<String>,
    pub port: u16,
    pub token: String,
    pub name: String,
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bt: Option<String>,
}

pub fn os_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    }
}
