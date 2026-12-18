//! Event names and payloads emitted to the frontend.

use crate::protocol::NotificationPostedPayload;
use serde::Serialize;

pub const CONNECTION_STATE: &str = "connection_state";
pub const DEVICE_STATUS: &str = "device_status";
pub const NOTIFICATION_POSTED: &str = "notification_posted";
pub const NOTIFICATION_REMOVED: &str = "notification_removed";
pub const NOTIFICATION_REPLIED: &str = "notification_replied";
pub const TOAST_QUEUE_UPDATED: &str = "toast_queue_updated";
pub const CLIPBOARD_ENTRY: &str = "clipboard_entry";
pub const OTP_DETECTED: &str = "otp_detected";
pub const SERVER_STATE: &str = "server_state";
pub const PAIRING_CHANGED: &str = "pairing_changed";
pub const SETTINGS_CHANGED: &str = "settings_changed";
pub const USB_BRIDGE_CHANGED: &str = "usb_bridge_changed";
pub const BLUETOOTH_STATUS_CHANGED: &str = "bluetooth_status_changed";
pub const SCRCPY_STATE_CHANGED: &str = "scrcpy_state_changed";
pub const SCRCPY_LOG: &str = "scrcpy_log";
pub const CALL_STATE_CHANGED: &str = "call_state_changed";
pub const CALL_LOG_UPDATED: &str = "call_log_updated";
pub const CONTACTS_UPDATED: &str = "contacts_updated";
pub const PHONE_ERROR: &str = "phone_error";
pub const SMS_THREADS_UPDATED: &str = "sms_threads_updated";
pub const SMS_MESSAGES_UPDATED: &str = "sms_messages_updated";
pub const SMS_SEND_RESULT: &str = "sms_send_result";
pub const SMS_LIVE_UPDATED: &str = "sms_live_updated";
pub const FILE_TRANSFER_UPDATED: &str = "file_transfer_updated";
pub const FILE_TRANSFERS_CLEARED: &str = "file_transfers_cleared";

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum ToastKind {
    #[default]
    Notification,
    Clipboard,
    File,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationEvent {
    #[serde(flatten)]
    pub notification: NotificationPostedPayload,
    pub otp: Option<String>,
    pub received_at: i64,
    pub toast_kind: ToastKind,
    pub auto_copied: bool,
    pub toast_duration_ms: Option<u32>,
    #[serde(default)]
    pub file_path: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationRepliedEvent {
    pub key: String,
    pub text: String,
    pub ts: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OtpEvent {
    pub code: String,
    pub notification_key: String,
    pub app_name: String,
    pub title: String,
    pub copied: bool,
    pub ts: i64,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ClipSource {
    Pc,
    Phone,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardEntryEvent {
    pub id: String,
    pub text: String,
    pub source: ClipSource,
    pub ts: i64,
    /// Whether the entry was synced to the other side.
    pub synced: bool,
}
