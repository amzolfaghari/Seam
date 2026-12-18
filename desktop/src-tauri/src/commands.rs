//! Tauri commands invoked by the frontend.

use crate::events::{self, NotificationEvent, NotificationRepliedEvent};
use crate::protocol::{
    close_code, kind, now_ms, CallActionPayload, CallLogRequestPayload, CallStateChangedPayload,
    ClipboardUpdatePayload, ContactsRequestPayload, NotificationKeyPayload,
    NotificationReplyPayload, QrPayload, SmsMessagesRequestPayload, SmsSendPayload,
    SmsThreadsRequestPayload, PROTOCOL_VERSION,
};
use crate::settings::{generate_token, Settings};
use crate::state::{state, AppState, ConnectionSnapshot, RecentReply, ServerStatus};
use crate::{bluetooth, clipboard, mdns, network, server, toast, tray, usb_bridge};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

type CmdResult<T> = Result<T, String>;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PairingInfo {
    pub host: String,
    pub alt_hosts: Vec<String>,
    pub port: u16,
    pub token: String,
    pub device_name: String,
    pub desktop_id: String,
    pub protocol_version: u32,
    pub bt_address: Option<String>,
    /// Exact string to encode in the QR code (PROTOCOL.md §2.1).
    pub qr_payload: String,
}

pub(crate) fn pairing_info(st: &AppState) -> PairingInfo {
    let settings = st.settings();
    let identity = st.identity.read().clone();
    let (host, alt_hosts) = network::lan_ipv4();
    let bt_address = st.bluetooth.cached_address();
    let qr = QrPayload {
        pl: PROTOCOL_VERSION,
        host: host.clone(),
        alt: alt_hosts.clone(),
        port: settings.port,
        token: identity.token.clone(),
        name: settings.device_name.clone(),
        id: identity.desktop_id.clone(),
        bt: bt_address.clone(),
    };
    PairingInfo {
        host,
        alt_hosts,
        port: settings.port,
        token: identity.token,
        device_name: settings.device_name,
        desktop_id: identity.desktop_id,
        protocol_version: PROTOCOL_VERSION,
        bt_address,
        qr_payload: serde_json::to_string(&qr).unwrap_or_default(),
    }
}

#[tauri::command]
pub fn get_pairing_info(st: State<'_, AppState>) -> PairingInfo {
    pairing_info(&st)
}

#[tauri::command]
pub fn regenerate_token(app: AppHandle, st: State<'_, AppState>) -> CmdResult<PairingInfo> {
    let identity = {
        let mut id = st.identity.write();
        id.token = generate_token();
        id.clone()
    };
    st.store.save_identity(&identity)?;
    st.disconnect(&app, close_code::TOKEN_REVOKED, "token revoked");
    let info = pairing_info(&st);
    let _ = app.emit(events::PAIRING_CHANGED, &info);
    Ok(info)
}

#[tauri::command]
pub fn get_settings(st: State<'_, AppState>) -> Settings {
    st.settings()
}

#[tauri::command]
pub fn update_settings(
    app: AppHandle,
    st: State<'_, AppState>,
    settings: Settings,
) -> CmdResult<Settings> {
    let new = settings.sanitized();
    let old = st.settings();
    st.store.save_settings(&new)?;
    *st.settings.write() = new.clone();

    if old.port != new.port || old.connection_mode != new.connection_mode {
        st.disconnect(&app, close_code::NORMAL, "connection config changed");
        server::restart(&app);
        mdns::refresh(&app);
        usb_bridge::reconcile(&app);
        bluetooth::reconcile(&app);
    } else {
        if old.device_name != new.device_name {
            mdns::refresh(&app);
        }
        if old.usb_auto_bridge != new.usb_auto_bridge {
            usb_bridge::reconcile(&app);
        }
    }
    if old.port != new.port || old.device_name != new.device_name {
        let _ = app.emit(events::PAIRING_CHANGED, pairing_info(&st));
    }
    if old.theme != new.theme {
        toast::apply_window_theme(&app, new.theme);
    }
    if old.language != new.language {
        tray::refresh_locale(&app, new.language);
    }
    let _ = app.emit(events::SETTINGS_CHANGED, &new);
    Ok(new)
}

#[tauri::command]
pub fn get_connection_state(st: State<'_, AppState>) -> ConnectionSnapshot {
    st.snapshot()
}

#[tauri::command]
pub fn get_server_status(st: State<'_, AppState>) -> ServerStatus {
    st.server_status.read().clone()
}

#[tauri::command]
pub fn restart_server(app: AppHandle) {
    server::restart(&app);
    mdns::refresh(&app);
}

#[tauri::command]
pub fn send_reply(
    app: AppHandle,
    st: State<'_, AppState>,
    key: String,
    text: String,
) -> CmdResult<()> {
    let text = text.trim().to_string();
    if text.is_empty() {
        return Err("Reply is empty".into());
    }
    let prev_body = st
        .toasts
        .lock()
        .iter()
        .find(|t| t.notification.key == key)
        .map(|t| {
            t.notification
                .big_text
                .as_deref()
                .unwrap_or(&t.notification.text)
                .trim()
                .to_string()
        })
        .unwrap_or_default();

    st.send(
        kind::NOTIFICATION_REPLY,
        NotificationReplyPayload {
            key: key.clone(),
            text: text.clone(),
        },
    )?;

    let ts = now_ms();
    {
        let mut recent = st.recent_replies.lock();
        recent.retain(|_, v| ts - v.ts_ms < 30_000);
        recent.insert(
            key.clone(),
            RecentReply {
                reply_text: text.clone(),
                prev_body,
                ts_ms: ts,
            },
        );
    }

    toast::silent_remove(&app, &key);
    let _ = app.emit(
        events::NOTIFICATION_REPLIED,
        NotificationRepliedEvent {
            key,
            text,
            ts,
        },
    );
    Ok(())
}

#[tauri::command]
pub fn dismiss_notification(app: AppHandle, st: State<'_, AppState>, key: String) -> CmdResult<()> {
    // Best-effort send to phone (still remove locally if phone disconnected).
    let _ = st.send(
        kind::NOTIFICATION_DISMISS,
        NotificationKeyPayload { key: key.clone() },
    );
    let remaining = toast::remove(&app, &key);
    if remaining.is_empty() {
        toast::hide_if_idle(&app);
    }
    let _ = app.emit(
        events::NOTIFICATION_REMOVED,
        NotificationKeyPayload { key },
    );
    Ok(())
}

#[tauri::command]
pub fn get_toast_queue(st: State<'_, AppState>) -> Vec<NotificationEvent> {
    st.toasts.lock().clone()
}

#[tauri::command]
pub fn dismiss_toast_only(app: AppHandle, key: String) -> Vec<NotificationEvent> {
    let remaining = toast::remove(&app, &key);
    if remaining.is_empty() {
        toast::hide_if_idle(&app);
    }
    remaining
}

#[tauri::command]
pub fn sync_toast_window(app: AppHandle, height: f64, focus: bool) {
    toast::sync_window(&app, height, focus);
}

#[tauri::command]
pub fn hide_toast_window(app: AppHandle) {
    toast::hide_window(&app);
}

#[tauri::command]
pub fn focus_main_window(app: AppHandle) {
    tray::show_main_window(&app);
}

#[tauri::command]
pub fn close_main_window(app: AppHandle) {
    if state(&app).settings().minimize_to_tray {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.hide();
        }
    } else {
        crate::usb_bridge::cleanup_all_sync(&app);
        crate::scrcpy::kill_all(&app);
        app.exit(0);
    }
}

#[tauri::command]
pub fn push_clipboard(st: State<'_, AppState>, text: String) -> CmdResult<()> {
    if text.is_empty() {
        return Err("Clipboard text is empty".into());
    }
    if text.len() > crate::handlers::MAX_CLIPBOARD_BYTES {
        return Err("Clipboard text exceeds 1 MiB".into());
    }
    st.send(
        kind::CLIPBOARD_UPDATE,
        ClipboardUpdatePayload {
            text,
            source: Some("desktop".into()),
            auto_copy: false,
        },
    )
}

#[tauri::command]
pub fn disconnect_device(app: AppHandle, st: State<'_, AppState>) -> bool {
    st.disconnect(&app, close_code::NORMAL, "disconnected by user")
}

/// Copy text to the PC clipboard without syncing it to the phone.
#[tauri::command]
pub fn copy_to_clipboard(app: AppHandle, text: String) -> CmdResult<()> {
    clipboard::set_text(&app, text)
}

#[tauri::command]
pub fn send_call_action(
    st: State<'_, AppState>,
    action: String,
    phone_number: Option<String>,
    subscription_id: Option<i32>,
) -> CmdResult<()> {
    if !matches!(
        action.as_str(),
        "answer" | "reject" | "end" | "silence_ringer" | "dial"
    ) {
        return Err(format!("Unsupported call action: {action}"));
    }
    let cleaned_num = phone_number
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    if action == "dial" && cleaned_num.is_none() {
        return Err("Phone number is required to dial".into());
    }
    st.send(
        kind::CALL_ACTION,
        CallActionPayload {
            action,
            phone_number: cleaned_num,
            subscription_id,
        },
    )
}

#[tauri::command]
pub fn request_call_log(st: State<'_, AppState>, limit: Option<u32>) -> CmdResult<String> {
    let request_id = uuid::Uuid::new_v4().to_string();
    st.send(
        kind::CALL_LOG_REQUEST,
        CallLogRequestPayload {
            request_id: request_id.clone(),
            limit: Some(limit.unwrap_or(100)),
        },
    )?;
    Ok(request_id)
}

#[tauri::command]
pub fn request_contacts(st: State<'_, AppState>) -> CmdResult<String> {
    let request_id = uuid::Uuid::new_v4().to_string();
    st.send(
        kind::CONTACTS_REQUEST,
        ContactsRequestPayload {
            request_id: request_id.clone(),
        },
    )?;
    Ok(request_id)
}

#[tauri::command]
pub fn get_active_call(st: State<'_, AppState>) -> Option<CallStateChangedPayload> {
    st.active_call.lock().clone()
}

#[tauri::command]
pub fn request_sms_threads(st: State<'_, AppState>, limit: Option<u32>) -> CmdResult<String> {
    let request_id = uuid::Uuid::new_v4().to_string();
    st.send(
        kind::SMS_THREADS_REQUEST,
        SmsThreadsRequestPayload {
            request_id: request_id.clone(),
            limit: Some(limit.unwrap_or(50)),
        },
    )?;
    Ok(request_id)
}

#[tauri::command]
pub fn request_sms_messages(
    st: State<'_, AppState>,
    thread_id: String,
    address: Option<String>,
    limit: Option<u32>,
) -> CmdResult<String> {
    let request_id = uuid::Uuid::new_v4().to_string();
    st.send(
        kind::SMS_MESSAGES_REQUEST,
        SmsMessagesRequestPayload {
            request_id: request_id.clone(),
            thread_id,
            address,
            limit: Some(limit.unwrap_or(100)),
        },
    )?;
    Ok(request_id)
}

#[tauri::command]
pub fn send_sms(
    st: State<'_, AppState>,
    address: String,
    body: String,
    subscription_id: Option<i32>,
) -> CmdResult<String> {
    let addr = address.trim().to_string();
    if addr.is_empty() {
        return Err("Recipient phone number is empty".into());
    }
    if body.is_empty() {
        return Err("Message text is empty".into());
    }
    let request_id = uuid::Uuid::new_v4().to_string();
    st.send(
        kind::SMS_SEND,
        SmsSendPayload {
            request_id: request_id.clone(),
            address: addr,
            body,
            subscription_id,
        },
    )?;
    Ok(request_id)
}

#[tauri::command]
pub fn sync_sound_prefs(st: State<'_, AppState>, prefs: crate::audio::AudioPreferences) {
    *st.audio_prefs.write() = prefs;
}

#[tauri::command]
pub fn play_sound_cue(app: AppHandle, kind: String, volume: u8) {
    if let Some(cue) = crate::audio::SoundCue::from_str(&kind) {
        crate::audio::play_cue(&app, cue, volume);
    }
}
