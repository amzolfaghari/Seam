//! System clipboard watcher & writer.
//!
//! A single dedicated OS thread owns the `arboard::Clipboard` for the whole
//! app lifetime. On Linux this matters: X11/Wayland clipboard contents are
//! served by the owning process, so the instance that set the text must stay
//! alive. The thread polls for changes and receives write commands through a
//! channel. A hash of the last known text prevents sync loops (PROTOCOL §4.8).

use crate::events::{self, ClipSource, ClipboardEntryEvent};
use crate::handlers::MAX_CLIPBOARD_BYTES;
use crate::protocol::{kind, now_ms, ClipboardUpdatePayload};
use crate::state::state;
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const POLL_INTERVAL: Duration = Duration::from_millis(600);

pub struct ClipboardHandle {
    tx: Sender<String>,
}

fn hash_text(text: &str) -> u64 {
    let mut h = DefaultHasher::new();
    text.hash(&mut h);
    h.finish()
}

/// Write text to the PC clipboard **without** triggering a sync to the phone.
pub fn set_text(app: &AppHandle, text: String) -> Result<(), String> {
    let st = state(app);
    let handle = st
        .clipboard
        .get()
        .ok_or_else(|| "clipboard not initialised".to_string())?;
    handle
        .tx
        .send(text)
        .map_err(|_| "clipboard worker stopped".to_string())
}

pub fn spawn(app: AppHandle) -> ClipboardHandle {
    let (tx, rx) = mpsc::channel::<String>();
    std::thread::Builder::new()
        .name("seam-clipboard".into())
        .spawn(move || {
            let mut clipboard = loop {
                match arboard::Clipboard::new() {
                    Ok(c) => break c,
                    Err(e) => {
                        log::warn!("clipboard unavailable ({e}); retrying in 3s");
                        std::thread::sleep(Duration::from_secs(3));
                    }
                }
            };
            // Seed with current content so we don't push a stale clipboard on launch.
            let mut last_hash = clipboard.get_text().map(|t| hash_text(&t)).unwrap_or(0);

            loop {
                match rx.recv_timeout(POLL_INTERVAL) {
                    Ok(text) => {
                        last_hash = hash_text(&text);
                        if let Err(e) = clipboard.set_text(text) {
                            log::warn!("clipboard write failed: {e}");
                        }
                    }
                    Err(RecvTimeoutError::Timeout) => {
                        let Ok(text) = clipboard.get_text() else { continue };
                        if text.is_empty() {
                            continue;
                        }
                        let h = hash_text(&text);
                        if h != last_hash {
                            last_hash = h;
                            on_pc_clipboard(&app, text);
                        }
                    }
                    Err(RecvTimeoutError::Disconnected) => break,
                }
            }
        })
        .expect("spawn clipboard thread");
    ClipboardHandle { tx }
}

fn on_pc_clipboard(app: &AppHandle, text: String) {
    if text.len() > MAX_CLIPBOARD_BYTES {
        return;
    }
    let st = state(app);
    let synced = st.settings().clipboard_sync
        && st
            .send(
                kind::CLIPBOARD_UPDATE,
                ClipboardUpdatePayload {
                    text: text.clone(),
                    source: Some("desktop".into()),
                    auto_copy: false,
                },
            )
            .is_ok();
    let _ = app.emit(
        events::CLIPBOARD_ENTRY,
        ClipboardEntryEvent {
            id: uuid::Uuid::new_v4().to_string(),
            text,
            source: ClipSource::Pc,
            ts: now_ms(),
            synced,
        },
    );
}
