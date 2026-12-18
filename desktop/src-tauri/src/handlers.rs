//! Dispatch of packets received from the phone across active transports
//! (Wi-Fi WebSocket, USB `adb reverse` WebSocket, and Bluetooth RFCOMM).

use crate::events::{self, ClipSource, ClipboardEntryEvent, NotificationEvent, OtpEvent, ToastKind};
use crate::protocol::{
    kind, now_ms, ActiveTransport, CallLogResponsePayload, CallStateChangedPayload,
    ClipboardUpdatePayload, ContactsResponsePayload, DeviceStatusPayload, Envelope, ErrorPayload,
    FileCancelPayload, FileCompletePayload, FileProgressPayload, FileUploadInitPayload,
    NotificationKeyPayload, NotificationPostedPayload, PingPayload, SmsMessagesResponsePayload,
    SmsSendResultPayload, SmsThreadsResponsePayload, SmsUpdatedPayload,
};
use crate::settings::{AppLanguage, NotificationStyle, PhoneClipboardMode};
use crate::state::state;
use crate::{clipboard, files, otp, toast};
use tauri::{AppHandle, Emitter};

/// Max clipboard payload accepted / sent (PROTOCOL.md §4.8).
pub const MAX_CLIPBOARD_BYTES: usize = 1024 * 1024;
const REPLY_REPOPUP_COOLDOWN_MS: i64 = 8_000;

pub fn handle_incoming(app: &AppHandle, env: Envelope) {
    let result = match env.kind.as_str() {
        kind::DEVICE_STATUS => env
            .parse_payload::<DeviceStatusPayload>()
            .map(|mut s| {
                s.battery.level = s.battery.level.min(100);
                state(app).set_device_status(app, s);
            }),
        kind::NOTIFICATION_POSTED => env
            .parse_payload::<NotificationPostedPayload>()
            .map(|n| on_notification(app, n)),
        kind::NOTIFICATION_REMOVED => env
            .parse_payload::<NotificationKeyPayload>()
            .map(|p| {
                let remaining = toast::remove(app, &p.key);
                if remaining.is_empty() {
                    toast::hide_if_idle(app);
                }
                let _ = app.emit(events::NOTIFICATION_REMOVED, p);
            }),
        kind::CLIPBOARD_UPDATE => env
            .parse_payload::<ClipboardUpdatePayload>()
            .map(|c| on_phone_clipboard(app, c)),
        kind::CALL_STATE_CHANGED => env
            .parse_payload::<CallStateChangedPayload>()
            .map(|c| on_call_state_changed(app, c)),
        kind::CALL_LOG_RESPONSE => env
            .parse_payload::<CallLogResponsePayload>()
            .map(|resp| {
                let _ = app.emit(events::CALL_LOG_UPDATED, resp);
            }),
        kind::CONTACTS_RESPONSE => env
            .parse_payload::<ContactsResponsePayload>()
            .map(|resp| {
                let _ = app.emit(events::CONTACTS_UPDATED, resp);
            }),
        kind::SMS_THREADS_RESPONSE => env
            .parse_payload::<SmsThreadsResponsePayload>()
            .map(|resp| {
                let _ = app.emit(events::SMS_THREADS_UPDATED, resp);
            }),
        kind::SMS_MESSAGES_RESPONSE => env
            .parse_payload::<SmsMessagesResponsePayload>()
            .map(|resp| {
                let _ = app.emit(events::SMS_MESSAGES_UPDATED, resp);
            }),
        kind::SMS_SEND_RESULT => env
            .parse_payload::<SmsSendResultPayload>()
            .map(|res| {
                let _ = app.emit(events::SMS_SEND_RESULT, res);
            }),
        kind::SMS_UPDATED => env
            .parse_payload::<SmsUpdatedPayload>()
            .map(|upd| {
                #[cfg(target_os = "linux")]
                if upd.latest_message.direction == "incoming" {
                    crate::audio::play_for_sms(app);
                }
                let _ = app.emit(events::SMS_LIVE_UPDATED, upd);
            }),
        kind::FILE_UPLOAD_INIT => env
            .parse_payload::<FileUploadInitPayload>()
            .map(|p| {
                if state(app).snapshot().active_transport == Some(ActiveTransport::Bluetooth) {
                    let _ = state(app).send(
                        kind::FILE_COMPLETE,
                        FileCompletePayload {
                            transfer_id: p.transfer_id,
                            success: false,
                            saved_location: None,
                            error: Some("High-speed file transfers require Wi-Fi or USB Cable".into()),
                        },
                    );
                } else {
                    files::on_file_upload_init(app, p);
                }
            }),
        kind::FILE_PROGRESS => env
            .parse_payload::<FileProgressPayload>()
            .map(|p| files::on_file_progress(app, p)),
        kind::FILE_COMPLETE => env
            .parse_payload::<FileCompletePayload>()
            .map(|p| files::on_file_complete(app, p)),
        kind::FILE_CANCEL => env
            .parse_payload::<FileCancelPayload>()
            .map(|p| files::on_file_cancel(app, p)),
        kind::PING => {
            let p = env.parse_payload::<PingPayload>().unwrap_or_default();
            state(app).send(kind::PONG, p)
        }
        kind::PONG => Ok(()),
        kind::ERROR => env.parse_payload::<ErrorPayload>().map(|e| {
            log::warn!("phone reported error {}: {:?}", e.code, e.message);
            let _ = app.emit(events::PHONE_ERROR, e);
        }),
        kind::AUTH => Err("unexpected auth packet after handshake".into()),
        other => {
            log::debug!("ignoring unknown packet type `{other}`");
            Ok(())
        }
    };
    if let Err(e) = result {
        log::warn!("{e}");
    }
}

fn should_suppress_post_reply_toast(app: &AppHandle, n: &NotificationPostedPayload, now: i64) -> bool {
    let incoming_body = n.big_text.as_deref().unwrap_or(&n.text).trim();
    let st = state(app);
    let mut recent = st.recent_replies.lock();
    recent.retain(|_, v| now - v.ts_ms < 30_000);
    let Some(entry) = recent.get(&n.key) else {
        return false;
    };
    if now - entry.ts_ms > REPLY_REPOPUP_COOLDOWN_MS {
        return false;
    }
    incoming_body.is_empty()
        || incoming_body == entry.reply_text
        || incoming_body.ends_with(&entry.reply_text)
        || (!entry.prev_body.is_empty() && incoming_body == entry.prev_body)
}

fn on_notification(app: &AppHandle, n: NotificationPostedPayload) {
    let settings = state(app).settings();
    let received_at = now_ms();

    if should_suppress_post_reply_toast(app, &n, received_at) {
        log::debug!("suppressed post-reply re-notification for `{}`", n.key);
        return;
    }

    let otp = if settings.auto_otp {
        let haystack = [
            n.title.as_str(),
            n.text.as_str(),
            n.big_text.as_deref().unwrap_or_default(),
        ]
        .join("\n");
        otp::extract_otp(&haystack)
    } else {
        None
    };

    let event = NotificationEvent {
        notification: n.clone(),
        otp: otp.clone(),
        received_at,
        toast_kind: ToastKind::Notification,
        auto_copied: false,
        toast_duration_ms: None,
        file_path: None,
    };
    let _ = app.emit(events::NOTIFICATION_POSTED, &event);

    if let Some(code) = &otp {
        // Copy without echoing it back to the phone.
        let copied = clipboard::set_text(app, code.clone()).is_ok();
        let _ = app.emit(
            events::OTP_DETECTED,
            OtpEvent {
                code: code.clone(),
                notification_key: n.key.clone(),
                app_name: n.app_name.clone(),
                title: n.title.clone(),
                copied,
                ts: received_at,
            },
        );
    }

    if !n.is_ongoing {
        #[cfg(target_os = "linux")]
        crate::audio::play_for_notification(app, &n.package_name);
    }

    if settings.native_notifications && !n.is_ongoing {
        match settings.notification_style {
            NotificationStyle::Custom => {
                toast::push(app, event);
            }
            NotificationStyle::Native => {
                show_native_os_notification(app, &n, otp.as_deref());
            }
        }
    }
}

pub(crate) fn show_native_os_notification(
    app: &AppHandle,
    n: &NotificationPostedPayload,
    otp: Option<&str>,
) {
    let lang = state(app).settings().language;
    let (title, body) = match otp {
        Some(code) => match lang {
            AppLanguage::Fa => (
                format!("{} · کد {code}", n.app_name),
                "کد یک‌بارمصرف در کلیپ‌بورد کپی شد".to_string(),
            ),
            AppLanguage::En => (
                format!("{} · Code {code}", n.app_name),
                "One-time code copied to clipboard".to_string(),
            ),
        },
        None => {
            let title = if n.title.is_empty() {
                n.app_name.clone()
            } else {
                format!("{} · {}", n.app_name, n.title)
            };
            (title, n.big_text.clone().unwrap_or_else(|| n.text.clone()))
        }
    };

    let icon_path = state(app)
        .icon_path
        .as_ref()
        .map(|p| p.to_string_lossy().to_string());

    #[cfg(target_os = "linux")]
    {
        let icon = icon_path.unwrap_or_else(|| "seam".to_string());
        tauri::async_runtime::spawn_blocking(move || {
            let mut notif = notify_rust::Notification::new();
            notif
                .appname("Seam")
                .summary(&title)
                .body(&body)
                .icon(&icon)
                .hint(notify_rust::Hint::DesktopEntry(
                    "app.seam.desktop".to_string(),
                ));
            if let Err(e) = notif.show() {
                log::warn!("native notification failed: {e}");
            }
        });
    }

    #[cfg(not(target_os = "linux"))]
    {
        use tauri_plugin_notification::NotificationExt;
        let mut builder = app.notification().builder().title(title).body(body);
        if let Some(icon) = icon_path {
            builder = builder.icon(icon);
        }
        if let Err(e) = builder.show() {
            log::warn!("native notification failed: {e}");
        }
    }
}

fn on_phone_clipboard(app: &AppHandle, payload: ClipboardUpdatePayload) {
    let text = payload.text;
    if text.is_empty() || text.len() > MAX_CLIPBOARD_BYTES {
        return;
    }

    let st = state(app);
    let settings = st.settings();
    let should_auto_copy = payload.auto_copy
        || (settings.clipboard_sync && settings.phone_clipboard_mode == PhoneClipboardMode::Auto);

    let mut applied = false;
    if should_auto_copy {
        match clipboard::set_text(app, text.clone()) {
            Ok(()) => applied = true,
            Err(e) => log::warn!("failed to apply phone clipboard: {e}"),
        }
    }

    let ts = now_ms();
    let entry_id = uuid::Uuid::new_v4().to_string();
    let _ = app.emit(
        events::CLIPBOARD_ENTRY,
        ClipboardEntryEvent {
            id: entry_id.clone(),
            text: text.clone(),
            source: ClipSource::Phone,
            ts,
            synced: applied,
        },
    );

    if !settings.native_notifications {
        return;
    }

    let device_name = st
        .snapshot()
        .device
        .map(|d| d.name)
        .unwrap_or_else(|| "Android Phone".to_string());

    if !applied || settings.notification_style == NotificationStyle::Custom {
        let clip_toast = NotificationEvent {
            notification: NotificationPostedPayload {
                key: format!("clipboard::{entry_id}"),
                package_name: "app.seam.clipboard".to_string(),
                app_name: device_name,
                title: String::new(),
                text,
                big_text: None,
                sub_text: None,
                posted_at: ts,
                can_reply: false,
                is_ongoing: false,
                category: Some("clipboard".to_string()),
                icon_base64: None,
            },
            otp: None,
            received_at: ts,
            toast_kind: ToastKind::Clipboard,
            auto_copied: applied,
            toast_duration_ms: Some(if applied { 3_500 } else { 6_000 }),
            file_path: None,
        };
        toast::push(app, clip_toast);
    } else {
        let (clip_prefix, copied_title) = match settings.language {
            AppLanguage::Fa => ("کلیپ‌بورد", "در کلیپ‌بورد رایانه کپی شد"),
            AppLanguage::En => ("Clipboard", "Copied to PC clipboard"),
        };
        let native_notif = NotificationPostedPayload {
            key: format!("clipboard::{entry_id}"),
            package_name: "app.seam.clipboard".to_string(),
            app_name: format!("{clip_prefix} · {device_name}"),
            title: copied_title.to_string(),
            text,
            big_text: None,
            sub_text: None,
            posted_at: ts,
            can_reply: false,
            is_ongoing: false,
            category: Some("clipboard".to_string()),
            icon_base64: None,
        };
        show_native_os_notification(app, &native_notif, None);
    }
}

fn on_call_state_changed(app: &AppHandle, call: CallStateChangedPayload) {
    let active = matches!(call.state.as_str(), "ringing" | "dialing" | "active");
    let changed = {
        let st = state(app);
        let mut slot = st.active_call.lock();
        let next = if active { Some(call.clone()) } else { None };
        if *slot == next {
            false
        } else {
            *slot = next;
            true
        }
    };
    if changed {
        let _ = app.emit(events::CALL_STATE_CHANGED, &call);
        if active {
            toast::sync_window(app, 184.0, false);
        }
    }
}
