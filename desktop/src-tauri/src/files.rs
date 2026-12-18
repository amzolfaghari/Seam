//! High-speed HTTP/1.1 file streaming (multiplexed on port 51820),
//! queue management, native file/folder pickers, and transfer history.

use crate::events::{self, NotificationEvent, ToastKind};
use crate::protocol::{
    kind, now_ms, FileCancelPayload, FileCompletePayload, FileOfferPayload, FileProgressPayload,
    FileUploadInitPayload, NotificationPostedPayload,
};
use crate::settings::NotificationStyle;
use crate::state::state;
use crate::toast;
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::{Duration, Instant};
use subtle::ConstantTimeEq;
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::net::TcpStream;
use tokio::sync::Notify;
use tokio_util::sync::CancellationToken;

const MAX_CONCURRENT_OFFERS: usize = 2;
const MAX_HISTORY_ITEMS: usize = 100;
const STREAM_CHUNK_BYTES: usize = 64 * 1024;
const PROGRESS_EMIT_INTERVAL: Duration = Duration::from_millis(150);
const MAX_HTTP_HEADER_BYTES: usize = 16 * 1024;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TransferDirection {
    PcToPhone,
    PhoneToPc,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TransferStatus {
    Queued,
    Transferring,
    Completed,
    Failed,
    Cancelled,
}

impl TransferStatus {
    pub fn is_terminal(self) -> bool {
        matches!(self, Self::Completed | Self::Failed | Self::Cancelled)
    }

    pub fn is_active(self) -> bool {
        matches!(self, Self::Queued | Self::Transferring)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileTransferItem {
    pub transfer_id: String,
    pub file_name: String,
    pub mime_type: String,
    pub size_bytes: u64,
    pub bytes_transferred: u64,
    pub bytes_per_sec: u64,
    pub eta_sec: Option<u64>,
    pub direction: TransferDirection,
    pub status: TransferStatus,
    pub saved_path: Option<String>,
    pub error: Option<String>,
    pub started_at: i64,
    pub updated_at: i64,
}

struct ManagedTransfer {
    item: FileTransferItem,
    source_path: Option<PathBuf>,
    part_path: Option<PathBuf>,
    cancel_token: CancellationToken,
    started_instant: Instant,
    last_emit: Instant,
    offer_dispatched: bool,
}

pub struct FileTransferManager {
    history_path: PathBuf,
    items: Mutex<Vec<ManagedTransfer>>,
    init_notify: Notify,
}

impl FileTransferManager {
    pub fn new(config_dir: PathBuf) -> Self {
        let history_path = config_dir.join("transfers.json");
        let saved = load_persisted_history(&history_path);
        let now_inst = Instant::now();
        let loaded = saved
            .into_iter()
            .take(MAX_HISTORY_ITEMS)
            .map(|mut item| {
                if item.status.is_active() {
                    item.status = TransferStatus::Cancelled;
                    item.bytes_per_sec = 0;
                    item.eta_sec = None;
                }
                ManagedTransfer {
                    item,
                    source_path: None,
                    part_path: None,
                    cancel_token: CancellationToken::new(),
                    started_instant: now_inst,
                    last_emit: now_inst,
                    offer_dispatched: true,
                }
            })
            .collect();

        Self {
            history_path,
            items: Mutex::new(loaded),
            init_notify: Notify::new(),
        }
    }

    fn persist_snapshot(&self, snapshot: &[FileTransferItem]) {
        let terminal: Vec<FileTransferItem> = snapshot
            .iter()
            .filter(|i| i.status.is_terminal())
            .take(MAX_HISTORY_ITEMS)
            .cloned()
            .collect();
        if let Ok(json) = serde_json::to_string_pretty(&terminal) {
            let tmp = self.history_path.with_extension("json.tmp");
            if std::fs::write(&tmp, json).is_ok() {
                let _ = std::fs::rename(&tmp, &self.history_path);
            }
        }
    }

    fn emit_update(&self, app: &AppHandle, item: &FileTransferItem) {
        let _ = app.emit(events::FILE_TRANSFER_UPDATED, item);
        if item.status.is_terminal() {
            let snap: Vec<FileTransferItem> = {
                let guard = self.items.lock();
                guard.iter().map(|m| m.item.clone()).collect()
            };
            self.persist_snapshot(&snap);
        }
    }
}

fn load_persisted_history(path: &Path) -> Vec<FileTransferItem> {
    let Ok(raw) = std::fs::read_to_string(path) else {
        return Vec::new();
    };
    serde_json::from_str::<Vec<FileTransferItem>>(&raw).unwrap_or_default()
}

pub fn default_download_dir() -> PathBuf {
    dirs::download_dir()
        .or_else(|| dirs::home_dir().map(|h| h.join("Downloads")))
        .unwrap_or_else(std::env::temp_dir)
        .join("Seam")
}

pub fn effective_download_dir(app: &AppHandle) -> PathBuf {
    state(app)
        .settings()
        .download_dir
        .as_deref()
        .map(PathBuf::from)
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(default_download_dir)
}

/// Strictly sanitize an incoming filename (strip paths, `..`, control chars, Windows-invalid chars).
pub fn sanitize_filename(raw: &str) -> String {
    let tail = raw
        .rsplit(|c| c == '/' || c == '\\')
        .next()
        .unwrap_or(raw);

    let mut clean: String = tail
        .chars()
        .map(|c| {
            if c <= '\u{1F}' || c == '\u{7F}' || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();

    clean = clean.trim_matches(|c: char| c == ' ' || c == '.').to_string();
    if clean.is_empty() || clean == "." || clean == ".." {
        return "transfer.bin".to_string();
    }

    let stem_upper = clean
        .split('.')
        .next()
        .unwrap_or("")
        .to_ascii_uppercase();
    const RESERVED: &[&str] = &[
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7",
        "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];
    if RESERVED.contains(&stem_upper.as_str()) {
        clean = format!("_{clean}");
    }

    if clean.chars().count() > 180 {
        let path = Path::new(&clean);
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .filter(|e| e.len() <= 16);
        match ext {
            Some(ext) => {
                let keep = 180usize.saturating_sub(ext.chars().count() + 1);
                let head: String = clean.chars().take(keep).collect();
                clean = format!("{head}.{ext}");
            }
            None => clean = clean.chars().take(180).collect(),
        }
    }

    clean
}

/// Deduplicate destination path (`photo (1).jpg`, `photo (2).jpg`, …) when a file already exists.
pub fn deduplicate_path(dir: &Path, clean_name: &str) -> PathBuf {
    let candidate = dir.join(clean_name);
    if !candidate.exists() {
        return candidate;
    }

    let path = Path::new(clean_name);
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("file");
    let ext = path.extension().and_then(|e| e.to_str());

    for n in 1u32..=9999 {
        let next_name = match ext {
            Some(e) if !e.is_empty() => format!("{stem} ({n}).{e}"),
            _ => format!("{stem} ({n})"),
        };
        let next = dir.join(next_name);
        if !next.exists() {
            return next;
        }
    }

    dir.join(format!("{}-{clean_name}", now_ms()))
}

pub fn guess_mime_type(name: &str) -> &'static str {
    let ext = Path::new(name)
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase());
    match ext.as_deref() {
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("png") => "image/png",
        Some("webp") => "image/webp",
        Some("gif") => "image/gif",
        Some("heic") => "image/heic",
        Some("svg") => "image/svg+xml",
        Some("mp4") => "video/mp4",
        Some("mkv") => "video/x-matroska",
        Some("webm") => "video/webm",
        Some("mov") => "video/quicktime",
        Some("mp3") => "audio/mpeg",
        Some("m4a") => "audio/mp4",
        Some("wav") => "audio/wav",
        Some("ogg") => "audio/ogg",
        Some("flac") => "audio/flac",
        Some("pdf") => "application/pdf",
        Some("txt" | "log" | "md") => "text/plain",
        Some("json") => "application/json",
        Some("zip") => "application/zip",
        Some("rar") => "application/vnd.rar",
        Some("7z") => "application/x-7z-compressed",
        Some("tar" | "gz" | "tgz") => "application/gzip",
        Some("apk") => "application/vnd.android.package-archive",
        _ => "application/octet-stream",
    }
}

pub fn format_bytes(bytes: u64) -> String {
    const UNITS: [&str; 4] = ["B", "KB", "MB", "GB"];
    let mut val = bytes as f64;
    let mut idx = 0usize;
    while val >= 1024.0 && idx < UNITS.len() - 1 {
        val /= 1024.0;
        idx += 1;
    }
    if idx == 0 {
        format!("{bytes} B")
    } else if val >= 100.0 {
        format!("{val:.0} {}", UNITS[idx])
    } else {
        format!("{val:.1} {}", UNITS[idx])
    }
}

fn compute_rate_eta(transferred: u64, total: u64, started: Instant) -> (u64, Option<u64>) {
    let elapsed = started.elapsed().as_secs_f64();
    if elapsed < 0.05 || transferred == 0 {
        return (0, None);
    }
    let speed = (transferred as f64 / elapsed) as u64;
    let eta = if total > transferred && speed > 0 {
        Some((total - transferred) / speed)
    } else {
        None
    };
    (speed, eta)
}

fn update_progress(
    app: &AppHandle,
    transfer_id: &str,
    bytes_transferred: u64,
    total_override: Option<u64>,
    force_emit: bool,
) {
    let st = state(app);
    let emitted = {
        let mut guard = st.files.items.lock();
        let Some(entry) = guard.iter_mut().find(|m| m.item.transfer_id == transfer_id) else {
            return;
        };
        if entry.item.status.is_terminal() {
            return;
        }
        if entry.item.status == TransferStatus::Queued {
            entry.item.status = TransferStatus::Transferring;
            entry.started_instant = Instant::now();
        }
        if let Some(tot) = total_override.filter(|&v| v > 0) {
            entry.item.size_bytes = tot;
        }
        entry.item.bytes_transferred = bytes_transferred;
        let (bps, eta) =
            compute_rate_eta(bytes_transferred, entry.item.size_bytes, entry.started_instant);
        entry.item.bytes_per_sec = bps;
        entry.item.eta_sec = eta;
        entry.item.updated_at = now_ms();

        if force_emit || entry.last_emit.elapsed() >= PROGRESS_EMIT_INTERVAL {
            entry.last_emit = Instant::now();
            Some(entry.item.clone())
        } else {
            None
        }
    };

    if let Some(item) = emitted {
        st.files.emit_update(app, &item);
    }
}

fn finish_transfer(
    app: &AppHandle,
    transfer_id: &str,
    status: TransferStatus,
    saved_path: Option<String>,
    error: Option<String>,
) -> Option<FileTransferItem> {
    let st = state(app);
    let updated = {
        let mut guard = st.files.items.lock();
        let entry = guard.iter_mut().find(|m| m.item.transfer_id == transfer_id)?;
        if entry.item.status.is_terminal() && entry.item.status != TransferStatus::Completed {
            return None;
        }
        entry.item.status = status;
        entry.item.bytes_per_sec = 0;
        entry.item.eta_sec = None;
        if status == TransferStatus::Completed && entry.item.size_bytes > 0 {
            entry.item.bytes_transferred = entry.item.size_bytes;
        }
        if saved_path.is_some() {
            entry.item.saved_path = saved_path;
        }
        entry.item.error = error;
        entry.item.updated_at = now_ms();
        entry.part_path = None;
        entry.item.clone()
    };

    st.files.emit_update(app, &updated);
    Some(updated)
}

fn dispatch_next_offers(app: &AppHandle) {
    let st = state(app);
    let to_send: Vec<FileOfferPayload> = {
        let mut guard = st.files.items.lock();
        let active_offers = guard
            .iter()
            .filter(|m| {
                m.item.direction == TransferDirection::PcToPhone
                    && m.offer_dispatched
                    && m.item.status.is_active()
            })
            .count();

        let mut available_slots = MAX_CONCURRENT_OFFERS.saturating_sub(active_offers);
        let mut batch = Vec::new();
        for entry in guard.iter_mut().rev() {
            if available_slots == 0 {
                break;
            }
            if entry.item.direction == TransferDirection::PcToPhone
                && entry.item.status == TransferStatus::Queued
                && !entry.offer_dispatched
            {
                entry.offer_dispatched = true;
                available_slots -= 1;
                batch.push(FileOfferPayload {
                    transfer_id: entry.item.transfer_id.clone(),
                    file_name: entry.item.file_name.clone(),
                    mime_type: entry.item.mime_type.clone(),
                    size_bytes: entry.item.size_bytes,
                });
            }
        }
        batch
    };

    for offer in to_send {
        let tid = offer.transfer_id.clone();
        if let Err(err) = st.send(kind::FILE_OFFER, offer) {
            let _ = finish_transfer(app, &tid, TransferStatus::Failed, None, Some(err));
        }
    }
}

pub fn on_file_upload_init(app: &AppHandle, payload: FileUploadInitPayload) {
    let clean_name = sanitize_filename(&payload.file_name);
    let mime = if payload.mime_type.trim().is_empty() {
        guess_mime_type(&clean_name).to_string()
    } else {
        payload.mime_type
    };
    let now = now_ms();
    let now_inst = Instant::now();

    let item = FileTransferItem {
        transfer_id: payload.transfer_id.clone(),
        file_name: clean_name,
        mime_type: mime,
        size_bytes: payload.size_bytes,
        bytes_transferred: 0,
        bytes_per_sec: 0,
        eta_sec: None,
        direction: TransferDirection::PhoneToPc,
        status: TransferStatus::Transferring,
        saved_path: None,
        error: None,
        started_at: now,
        updated_at: now,
    };

    let st = state(app);
    {
        let mut guard = st.files.items.lock();
        guard.retain(|m| m.item.transfer_id != payload.transfer_id);
        guard.insert(
            0,
            ManagedTransfer {
                item: item.clone(),
                source_path: None,
                part_path: None,
                cancel_token: CancellationToken::new(),
                started_instant: now_inst,
                last_emit: now_inst,
                offer_dispatched: true,
            },
        );
        if guard.len() > MAX_HISTORY_ITEMS + 20 {
            guard.truncate(MAX_HISTORY_ITEMS + 20);
        }
    }
    st.files.init_notify.notify_waiters();
    st.files.emit_update(app, &item);
}

pub fn on_file_progress(app: &AppHandle, payload: FileProgressPayload) {
    update_progress(
        app,
        &payload.transfer_id,
        payload.bytes_transferred,
        Some(payload.total_bytes),
        false,
    );
}

pub fn on_file_complete(app: &AppHandle, payload: FileCompletePayload) {
    let status = if payload.success {
        TransferStatus::Completed
    } else {
        TransferStatus::Failed
    };
    let _ = finish_transfer(
        app,
        &payload.transfer_id,
        status,
        payload.saved_location,
        payload.error,
    );
    dispatch_next_offers(app);
}

pub fn on_file_cancel(app: &AppHandle, payload: FileCancelPayload) {
    let (token, part) = {
        let st = state(app);
        let guard = st.files.items.lock();
        guard
            .iter()
            .find(|m| m.item.transfer_id == payload.transfer_id)
            .map(|m| (Some(m.cancel_token.clone()), m.part_path.clone()))
            .unwrap_or((None, None))
    };

    if let Some(tok) = token {
        tok.cancel();
    }
    if let Some(part_file) = part {
        let _ = std::fs::remove_file(part_file);
    }

    let _ = finish_transfer(
        app,
        &payload.transfer_id,
        TransferStatus::Cancelled,
        None,
        Some("Cancelled by phone".into()),
    );
    dispatch_next_offers(app);
}

pub fn on_device_disconnected(app: &AppHandle) {
    let st = state(app);
    let active: Vec<(String, CancellationToken, Option<PathBuf>)> = {
        let guard = st.files.items.lock();
        guard
            .iter()
            .filter(|m| m.item.status.is_active())
            .map(|m| {
                (
                    m.item.transfer_id.clone(),
                    m.cancel_token.clone(),
                    m.part_path.clone(),
                )
            })
            .collect()
    };

    for (tid, tok, part) in active {
        tok.cancel();
        if let Some(p) = part {
            let _ = std::fs::remove_file(p);
        }
        let _ = finish_transfer(
            app,
            &tid,
            TransferStatus::Failed,
            None,
            Some("Device disconnected".into()),
        );
    }
}

fn show_file_received_toast(app: &AppHandle, item: &FileTransferItem) {
    let Some(saved_path) = item.saved_path.clone() else {
        return;
    };
    let st = state(app);
    let settings = st.settings();
    if !settings.native_notifications {
        return;
    }

    let device_name = st
        .snapshot()
        .device
        .map(|d| d.name)
        .unwrap_or_else(|| "Android Phone".to_string());
    let size_text = format_bytes(item.size_bytes);
    let ts = now_ms();

    #[cfg(target_os = "linux")]
    crate::audio::play_for_file(app);

    let payload = NotificationPostedPayload {
        key: format!("file::{}", item.transfer_id),
        package_name: "app.seam.files".to_string(),
        app_name: device_name,
        title: item.file_name.clone(),
        text: size_text,
        big_text: None,
        sub_text: None,
        posted_at: ts,
        can_reply: false,
        is_ongoing: false,
        category: Some("file".to_string()),
        icon_base64: None,
    };

    match settings.notification_style {
        NotificationStyle::Custom => {
            let ev = NotificationEvent {
                notification: payload,
                otp: None,
                received_at: ts,
                toast_kind: ToastKind::File,
                auto_copied: false,
                toast_duration_ms: Some(6_000),
                file_path: Some(saved_path),
            };
            toast::push(app, ev);
        }
        NotificationStyle::Native => {
            crate::handlers::show_native_os_notification(app, &payload, None);
        }
    }
}

// ─────────────────────────── HTTP Multiplexed Routes ───────────────────────────

async fn write_http_status(stream: &mut TcpStream, status: &str, body: &str) {
    let resp = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(resp.as_bytes()).await;
    let _ = stream.flush().await;
}

pub async fn handle_http_connection(app: AppHandle, mut stream: TcpStream, peer: SocketAddr) {
    let mut raw = Vec::with_capacity(2048);
    let mut chunk = [0u8; 2048];
    let header_end: usize;

    loop {
        if raw.len() >= MAX_HTTP_HEADER_BYTES {
            write_http_status(&mut stream, "431 Request Header Fields Too Large", "headers too large").await;
            return;
        }
        match tokio::time::timeout(Duration::from_secs(10), stream.read(&mut chunk)).await {
            Ok(Ok(0)) | Ok(Err(_)) | Err(_) => return,
            Ok(Ok(n)) => {
                raw.extend_from_slice(&chunk[..n]);
                if let Some(pos) = raw.windows(4).position(|w| w == b"\r\n\r\n") {
                    header_end = pos + 4;
                    break;
                }
            }
        }
    }

    let mut headers = [httparse::EMPTY_HEADER; 48];
    let mut req = httparse::Request::new(&mut headers);
    let parsed_offset = match req.parse(&raw) {
        Ok(httparse::Status::Complete(n)) => n,
        _ => {
            write_http_status(&mut stream, "400 Bad Request", "malformed http request").await;
            return;
        }
    };

    let method = req.method.unwrap_or_default().to_ascii_uppercase();
    let full_path = req.path.unwrap_or_default().split('?').next().unwrap_or_default().to_string();

    let mut auth_header: Option<String> = None;
    let mut content_length: Option<u64> = None;
    let mut is_chunked = false;
    let mut expect_continue = false;

    for h in req.headers.iter() {
        let name = h.name.to_ascii_lowercase();
        let val = String::from_utf8_lossy(h.value).trim().to_string();
        match name.as_str() {
            "authorization" => auth_header = Some(val),
            "content-length" => content_length = val.parse::<u64>().ok(),
            "transfer-encoding" => {
                if val.to_ascii_lowercase().contains("chunked") {
                    is_chunked = true;
                }
            }
            "expect" => {
                if val.eq_ignore_ascii_case("100-continue") {
                    expect_continue = true;
                }
            }
            _ => {}
        }
    }

    let token_ok = {
        let expected = state(&app).identity.read().token.clone();
        auth_header
            .as_deref()
            .and_then(|v| {
                let mut parts = v.splitn(2, ' ');
                let scheme = parts.next()?;
                let bearer = parts.next()?.trim();
                if scheme.eq_ignore_ascii_case("Bearer") {
                    Some(bool::from(bearer.as_bytes().ct_eq(expected.as_bytes())))
                } else {
                    None
                }
            })
            .unwrap_or(false)
    };

    if !token_ok {
        log::warn!("rejected unauthorized HTTP file request from {peer}: {method} {full_path}");
        write_http_status(&mut stream, "401 Unauthorized", "invalid bearer token").await;
        return;
    }

    let leftover = raw[parsed_offset.max(header_end)..].to_vec();

    if method == "GET" {
        if let Some(transfer_id) = full_path.strip_prefix("/api/files/download/") {
            if transfer_id.is_empty() || transfer_id.contains('/') {
                write_http_status(&mut stream, "404 Not Found", "invalid transfer id").await;
                return;
            }
            serve_download(app, stream, transfer_id.to_string()).await;
            return;
        }
    } else if method == "PUT" {
        if let Some(transfer_id) = full_path.strip_prefix("/api/files/upload/") {
            if transfer_id.is_empty() || transfer_id.contains('/') {
                write_http_status(&mut stream, "404 Not Found", "invalid transfer id").await;
                return;
            }
            if expect_continue {
                let _ = stream.write_all(b"HTTP/1.1 100 Continue\r\n\r\n").await;
                let _ = stream.flush().await;
            }
            serve_upload(app, stream, transfer_id.to_string(), content_length, is_chunked, leftover).await;
            return;
        }
    }

    write_http_status(&mut stream, "404 Not Found", "route not found").await;
}

async fn serve_download(app: AppHandle, mut stream: TcpStream, transfer_id: String) {
    let lookup = {
        let st = state(&app);
        let guard = st.files.items.lock();
        guard
            .iter()
            .find(|m| {
                m.item.transfer_id == transfer_id
                    && m.item.direction == TransferDirection::PcToPhone
                    && m.item.status.is_active()
            })
            .and_then(|m| {
                m.source_path.clone().map(|p| {
                    (
                        p,
                        m.item.mime_type.clone(),
                        m.item.file_name.clone(),
                        m.cancel_token.clone(),
                    )
                })
            })
    };

    let Some((source_path, mime_type, file_name, cancel_token)) = lookup else {
        write_http_status(&mut stream, "404 Not Found", "transfer not found or inactive").await;
        return;
    };

    let mut file = match tokio::fs::File::open(&source_path).await {
        Ok(f) => f,
        Err(e) => {
            let msg = format!("Failed to open source file: {e}");
            let _ = finish_transfer(&app, &transfer_id, TransferStatus::Failed, None, Some(msg.clone()));
            write_http_status(&mut stream, "500 Internal Server Error", &msg).await;
            return;
        }
    };

    let total_bytes = file.metadata().await.map(|m| m.len()).unwrap_or(0);
    update_progress(&app, &transfer_id, 0, Some(total_bytes), true);

    let safe_hdr_name = file_name.replace('"', "_");
    let headers = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: {mime_type}\r\nContent-Length: {total_bytes}\r\nContent-Disposition: attachment; filename=\"{safe_hdr_name}\"\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(headers.as_bytes()).await.is_err() {
        return;
    }

    let mut buf = vec![0u8; STREAM_CHUNK_BYTES];
    let mut sent_bytes = 0u64;

    loop {
        tokio::select! {
            _ = cancel_token.cancelled() => {
                let _ = finish_transfer(&app, &transfer_id, TransferStatus::Cancelled, None, Some("Cancelled".into()));
                return;
            }
            read_res = file.read(&mut buf) => {
                match read_res {
                    Ok(0) => break,
                    Ok(n) => {
                        if let Err(e) = stream.write_all(&buf[..n]).await {
                            let _ = finish_transfer(&app, &transfer_id, TransferStatus::Failed, None, Some(format!("Socket write error: {e}")));
                            return;
                        }
                        sent_bytes += n as u64;
                        update_progress(&app, &transfer_id, sent_bytes, Some(total_bytes), false);
                    }
                    Err(e) => {
                        let _ = finish_transfer(&app, &transfer_id, TransferStatus::Failed, None, Some(format!("Disk read error: {e}")));
                        return;
                    }
                }
            }
        }
    }

    let _ = stream.flush().await;
    update_progress(&app, &transfer_id, sent_bytes, Some(total_bytes), true);
}

async fn wait_for_upload_registration(
    app: &AppHandle,
    transfer_id: &str,
) -> Option<(String, u64, CancellationToken)> {
    let deadline = Instant::now() + Duration::from_secs(2);
    loop {
        {
            let st = state(app);
            let guard = st.files.items.lock();
            if let Some(m) = guard.iter().find(|m| {
                m.item.transfer_id == transfer_id
                    && m.item.direction == TransferDirection::PhoneToPc
                    && m.item.status.is_active()
            }) {
                return Some((
                    m.item.file_name.clone(),
                    m.item.size_bytes,
                    m.cancel_token.clone(),
                ));
            }
        }
        let now = Instant::now();
        if now >= deadline {
            return None;
        }
        let notify = &state(app).files.init_notify;
        let _ = tokio::time::timeout(deadline - now, notify.notified()).await;
    }
}

async fn read_http_line_crlf<R: tokio::io::AsyncBufRead + Unpin>(
    reader: &mut R,
) -> Result<String, String> {
    let mut line = String::new();
    let n = tokio::time::timeout(Duration::from_secs(30), reader.read_line(&mut line))
        .await
        .map_err(|_| "Timed out reading chunk header".to_string())?
        .map_err(|e| format!("Failed reading chunk header: {e}"))?;
    if n == 0 {
        return Err("Unexpected EOF in chunked stream".into());
    }
    Ok(line.trim_end_matches(|c| c == '\r' || c == '\n').to_string())
}

async fn serve_upload(
    app: AppHandle,
    mut stream: TcpStream,
    transfer_id: String,
    content_length: Option<u64>,
    is_chunked: bool,
    leftover: Vec<u8>,
) {
    let Some((file_name, expected_size, cancel_token)) =
        wait_for_upload_registration(&app, &transfer_id).await
    else {
        write_http_status(&mut stream, "404 Not Found", "unknown upload transfer id").await;
        return;
    };

    let target_dir = effective_download_dir(&app);
    if let Err(e) = tokio::fs::create_dir_all(&target_dir).await {
        let msg = format!("Cannot create download folder: {e}");
        let _ = finish_transfer(&app, &transfer_id, TransferStatus::Failed, None, Some(msg.clone()));
        let _ = state(&app).send(
            kind::FILE_COMPLETE,
            FileCompletePayload {
                transfer_id,
                success: false,
                saved_location: None,
                error: Some(msg.clone()),
            },
        );
        write_http_status(&mut stream, "500 Internal Server Error", &msg).await;
        return;
    }

    let part_path = target_dir.join(format!(".seam-{transfer_id}.part"));
    {
        let st = state(&app);
        let mut guard = st.files.items.lock();
        if let Some(m) = guard.iter_mut().find(|m| m.item.transfer_id == transfer_id) {
            m.part_path = Some(part_path.clone());
        }
    }

    let mut out_file = match tokio::fs::File::create(&part_path).await {
        Ok(f) => f,
        Err(e) => {
            let msg = format!("Cannot create temp file: {e}");
            let _ = finish_transfer(&app, &transfer_id, TransferStatus::Failed, None, Some(msg.clone()));
            let _ = state(&app).send(
                kind::FILE_COMPLETE,
                FileCompletePayload {
                    transfer_id,
                    success: false,
                    saved_location: None,
                    error: Some(msg.clone()),
                },
            );
            write_http_status(&mut stream, "500 Internal Server Error", &msg).await;
            return;
        }
    };

    let total_target = content_length.unwrap_or(expected_size);
    let mut written: u64 = 0;

    let (read_half, mut write_half) = tokio::io::split(stream);
    let combined_reader = tokio::io::AsyncReadExt::chain(std::io::Cursor::new(leftover), read_half);
    let mut buf_reader = BufReader::with_capacity(STREAM_CHUNK_BYTES, combined_reader);

    let stream_res: Result<(), (bool, String)> = async {
        if is_chunked {
            loop {
                let size_line = read_http_line_crlf(&mut buf_reader)
                    .await
                    .map_err(|e| (false, e))?;
                let hex_part = size_line.split(';').next().unwrap_or("").trim();
                let chunk_len = u64::from_str_radix(hex_part, 16)
                    .map_err(|_| (false, format!("Invalid HTTP chunk size: {hex_part}")))?;
                if chunk_len == 0 {
                    // Drain final CRLF / trailers.
                    let _ = read_http_line_crlf(&mut buf_reader).await;
                    break;
                }

                let mut remaining_chunk = chunk_len;
                let mut buf = vec![0u8; STREAM_CHUNK_BYTES];
                while remaining_chunk > 0 {
                    let want = remaining_chunk.min(buf.len() as u64) as usize;
                    tokio::select! {
                        _ = cancel_token.cancelled() => return Err((true, "Cancelled".into())),
                        res = buf_reader.read(&mut buf[..want]) => {
                            let n = res.map_err(|e| (false, format!("Upload read failed: {e}")))?;
                            if n == 0 {
                                return Err((false, "Upload stream closed unexpectedly".into()));
                            }
                            out_file
                                .write_all(&buf[..n])
                                .await
                                .map_err(|e| (false, format!("Disk write failed: {e}")))?;
                            remaining_chunk -= n as u64;
                            written += n as u64;
                            update_progress(&app, &transfer_id, written, Some(total_target.max(written)), false);
                        }
                    }
                }
                // Consume CRLF after each chunk.
                let mut crlf = [0u8; 2];
                buf_reader
                    .read_exact(&mut crlf)
                    .await
                    .map_err(|e| (false, format!("Malformed chunk terminator: {e}")))?;
            }
        } else {
            let mut remaining = content_length;
            let mut buf = vec![0u8; STREAM_CHUNK_BYTES];
            loop {
                if let Some(0) = remaining {
                    break;
                }
                let max_read = remaining
                    .map(|r| r.min(buf.len() as u64) as usize)
                    .unwrap_or(buf.len());
                tokio::select! {
                    _ = cancel_token.cancelled() => return Err((true, "Cancelled".into())),
                    res = tokio::time::timeout(Duration::from_secs(60), buf_reader.read(&mut buf[..max_read])) => {
                        let n = res
                            .map_err(|_| (false, "Upload stream timed out".to_string()))?
                            .map_err(|e| (false, format!("Upload read error: {e}")))?;
                        if n == 0 {
                            if let Some(rem) = remaining {
                                if rem > 0 {
                                    return Err((false, "Upload terminated before Content-Length completed".into()));
                                }
                            }
                            break;
                        }
                        out_file
                            .write_all(&buf[..n])
                            .await
                            .map_err(|e| (false, format!("Disk write error: {e}")))?;
                        written += n as u64;
                        if let Some(rem) = remaining.as_mut() {
                            *rem -= n as u64;
                        }
                        update_progress(&app, &transfer_id, written, Some(total_target.max(written)), false);
                    }
                }
            }
        }
        out_file
            .flush()
            .await
            .map_err(|e| (false, format!("Disk flush failed: {e}")))?;
        Ok(())
    }
    .await;

    drop(out_file);

    if let Err((cancelled, err_msg)) = stream_res {
        let _ = tokio::fs::remove_file(&part_path).await;
        let status = if cancelled {
            TransferStatus::Cancelled
        } else {
            TransferStatus::Failed
        };
        let _ = finish_transfer(&app, &transfer_id, status, None, Some(err_msg.clone()));
        if !cancelled {
            let _ = state(&app).send(
                kind::FILE_COMPLETE,
                FileCompletePayload {
                    transfer_id,
                    success: false,
                    saved_location: None,
                    error: Some(err_msg.clone()),
                },
            );
        }
        let body = format!("HTTP/1.1 499 Client Closed\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{err_msg}", err_msg.len());
        let _ = write_half.write_all(body.as_bytes()).await;
        let _ = write_half.flush().await;
        return;
    }

    let final_path = deduplicate_path(&target_dir, &file_name);
    if let Err(e) = tokio::fs::rename(&part_path, &final_path).await {
        let _ = tokio::fs::remove_file(&part_path).await;
        let msg = format!("Failed to finalize saved file: {e}");
        let _ = finish_transfer(&app, &transfer_id, TransferStatus::Failed, None, Some(msg.clone()));
        let _ = state(&app).send(
            kind::FILE_COMPLETE,
            FileCompletePayload {
                transfer_id,
                success: false,
                saved_location: None,
                error: Some(msg.clone()),
            },
        );
        let resp = format!("HTTP/1.1 500 Internal Server Error\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{msg}", msg.len());
        let _ = write_half.write_all(resp.as_bytes()).await;
        let _ = write_half.flush().await;
        return;
    }

    let final_str = final_path.to_string_lossy().to_string();
    let saved_name = final_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(&file_name)
        .to_string();

    {
        let st = state(&app);
        let mut guard = st.files.items.lock();
        if let Some(m) = guard.iter_mut().find(|m| m.item.transfer_id == transfer_id) {
            m.item.file_name = saved_name;
            m.item.size_bytes = written;
            m.item.bytes_transferred = written;
        }
    }

    if let Some(completed_item) = finish_transfer(
        &app,
        &transfer_id,
        TransferStatus::Completed,
        Some(final_str.clone()),
        None,
    ) {
        show_file_received_toast(&app, &completed_item);
    }

    let _ = state(&app).send(
        kind::FILE_COMPLETE,
        FileCompletePayload {
            transfer_id,
            success: true,
            saved_location: Some(final_str.clone()),
            error: None,
        },
    );

    let ok_resp = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 2\r\nConnection: close\r\n\r\nOK"
    );
    let _ = write_half.write_all(ok_resp.as_bytes()).await;
    let _ = write_half.flush().await;
}

// ────────────────────────────── Tauri Commands ──────────────────────────────

#[tauri::command]
pub async fn send_files_to_phone(
    app: AppHandle,
    paths: Vec<String>,
) -> Result<Vec<FileTransferItem>, String> {
    if paths.is_empty() {
        return Err("No files selected".into());
    }
    let st = state(&app);
    let snap = st.snapshot();
    if !snap.connected {
        return Err("Connect your Android phone first to send files".into());
    }
    if snap.active_transport == Some(crate::protocol::ActiveTransport::Bluetooth) {
        return Err(
            "High-speed file transfers require Wi-Fi or USB Cable. Switch mode in Pairing & Connection."
                .into(),
        );
    }

    let mut seen = HashSet::new();
    let mut created = Vec::new();
    let now = now_ms();
    let now_inst = Instant::now();

    for raw in paths {
        let trimmed = raw.trim();
        if trimmed.is_empty() || !seen.insert(trimmed.to_string()) {
            continue;
        }
        let path = PathBuf::from(trimmed);
        let meta = tokio::fs::metadata(&path)
            .await
            .map_err(|e| format!("Cannot read `{trimmed}`: {e}"))?;
        if meta.is_dir() {
            return Err(format!(
                "`{}` is a folder — drop or pick individual files",
                path.file_name().and_then(|n| n.to_str()).unwrap_or(trimmed)
            ));
        }
        let file_name = path
            .file_name()
            .and_then(|n| n.to_str())
            .map(sanitize_filename)
            .unwrap_or_else(|| "file.bin".to_string());
        let mime = guess_mime_type(&file_name).to_string();
        let transfer_id = uuid::Uuid::new_v4().to_string();

        let item = FileTransferItem {
            transfer_id: transfer_id.clone(),
            file_name,
            mime_type: mime,
            size_bytes: meta.len(),
            bytes_transferred: 0,
            bytes_per_sec: 0,
            eta_sec: None,
            direction: TransferDirection::PcToPhone,
            status: TransferStatus::Queued,
            saved_path: Some(trimmed.to_string()),
            error: None,
            started_at: now,
            updated_at: now,
        };
        created.push((item, path));
    }

    if created.is_empty() {
        return Err("No valid files to send".into());
    }

    let out_items: Vec<FileTransferItem> = {
        let mut guard = st.files.items.lock();
        for (item, path) in created.iter().rev() {
            guard.insert(
                0,
                ManagedTransfer {
                    item: item.clone(),
                    source_path: Some(path.clone()),
                    part_path: None,
                    cancel_token: CancellationToken::new(),
                    started_instant: now_inst,
                    last_emit: now_inst,
                    offer_dispatched: false,
                },
            );
        }
        created.iter().map(|(i, _)| i.clone()).collect()
    };

    for item in &out_items {
        st.files.emit_update(&app, item);
    }

    dispatch_next_offers(&app);
    Ok(out_items)
}

#[tauri::command]
pub fn cancel_file_transfer(app: AppHandle, transfer_id: String) -> Result<(), String> {
    let (token, part) = {
        let st = state(&app);
        let guard = st.files.items.lock();
        guard
            .iter()
            .find(|m| m.item.transfer_id == transfer_id)
            .map(|m| (Some(m.cancel_token.clone()), m.part_path.clone()))
            .unwrap_or((None, None))
    };

    if let Some(tok) = token {
        tok.cancel();
    }
    if let Some(p) = part {
        let _ = std::fs::remove_file(p);
    }

    let _ = state(&app).send(
        kind::FILE_CANCEL,
        FileCancelPayload {
            transfer_id: transfer_id.clone(),
        },
    );
    let _ = finish_transfer(
        &app,
        &transfer_id,
        TransferStatus::Cancelled,
        None,
        Some("Cancelled".into()),
    );
    dispatch_next_offers(&app);
    Ok(())
}

#[tauri::command]
pub fn get_file_transfers(app: AppHandle) -> Vec<FileTransferItem> {
    let st = state(&app);
    let guard = st.files.items.lock();
    guard.iter().map(|m| m.item.clone()).collect()
}

#[tauri::command]
pub fn clear_file_transfer_history(app: AppHandle) -> Vec<FileTransferItem> {
    let st = state(&app);
    let remaining: Vec<FileTransferItem> = {
        let mut guard = st.files.items.lock();
        guard.retain(|m| m.item.status.is_active());
        guard.iter().map(|m| m.item.clone()).collect()
    };
    st.files.persist_snapshot(&remaining);
    let _ = app.emit(events::FILE_TRANSFERS_CLEARED, &remaining);
    remaining
}

#[tauri::command]
pub fn get_download_dir(app: AppHandle) -> String {
    effective_download_dir(&app).to_string_lossy().to_string()
}

#[tauri::command]
pub fn set_download_dir(app: AppHandle, path: String) -> Result<String, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Download directory cannot be empty".into());
    }
    let dir = PathBuf::from(trimmed);
    std::fs::create_dir_all(&dir)
        .map_err(|e| format!("Cannot access folder `{trimmed}`: {e}"))?;

    let st = state(&app);
    let mut updated = st.settings();
    updated.download_dir = Some(dir.to_string_lossy().to_string());
    let sanitized = updated.sanitized();
    st.store.save_settings(&sanitized)?;
    *st.settings.write() = sanitized.clone();
    let _ = app.emit(events::SETTINGS_CHANGED, &sanitized);
    Ok(effective_download_dir(&app).to_string_lossy().to_string())
}

#[tauri::command]
pub fn open_file_path(path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("File path is empty".into());
    }
    let p = Path::new(trimmed);
    if !p.exists() {
        return Err("File no longer exists on disk".into());
    }

    #[cfg(target_os = "linux")]
    {
        let bin = crate::host_cmd::find_host_binary("xdg-open", &[])
            .unwrap_or_else(|| PathBuf::from("xdg-open"));
        let mut cmd = std::process::Command::new(bin);
        cmd.arg(p)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        crate::host_cmd::sanitize_std_cmd(&mut cmd);
        cmd.spawn()
            .map_err(|e| format!("Failed to open file: {e}"))?;
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("cmd")
            .args(["/C", "start", ""])
            .arg(p)
            .creation_flags(CREATE_NO_WINDOW)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("Failed to open file: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(p)
            .spawn()
            .map_err(|e| format!("Failed to open file: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
pub fn reveal_file_in_folder(path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Path is empty".into());
    }
    let p = Path::new(trimmed);
    if !p.exists() {
        return Err("File or folder no longer exists on disk".into());
    }

    if p.is_dir() {
        return open_file_path(trimmed.to_string());
    }

    #[cfg(target_os = "linux")]
    {
        let abs = std::fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf());
        let file_uri = format!("file://{}", abs.display());
        let dbus_ok = if let Some(gdbus) = crate::host_cmd::find_host_binary("gdbus", &[]) {
            let mut cmd = std::process::Command::new(gdbus);
            cmd.args([
                "call",
                "--session",
                "--dest",
                "org.freedesktop.FileManager1",
                "--object-path",
                "/org/freedesktop/FileManager1",
                "--method",
                "org.freedesktop.FileManager1.ShowItems",
                &format!("['{file_uri}']"),
                "",
            ])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
            crate::host_cmd::sanitize_std_cmd(&mut cmd);
            cmd.status().is_ok_and(|s| s.success())
        } else {
            false
        };
        if !dbus_ok {
            let parent = abs.parent().unwrap_or(&abs);
            let bin = crate::host_cmd::find_host_binary("xdg-open", &[])
                .unwrap_or_else(|| PathBuf::from("xdg-open"));
            let mut cmd = std::process::Command::new(bin);
            cmd.arg(parent)
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null());
            crate::host_cmd::sanitize_std_cmd(&mut cmd);
            cmd.spawn()
                .map_err(|e| format!("Failed to open folder: {e}"))?;
        }
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let arg = format!("/select,\"{}\"", p.display());
        std::process::Command::new("explorer.exe")
            .arg(arg)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Failed to open Explorer: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("-R")
            .arg(p)
            .spawn()
            .map_err(|e| format!("Failed to reveal file: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
pub async fn pick_files_to_send(app: AppHandle) -> Result<Vec<String>, String> {
    #[cfg(target_os = "linux")]
    {
        let (tx, rx) = tokio::sync::oneshot::channel::<Vec<String>>();
        let app_clone = app.clone();
        app.run_on_main_thread(move || {
            use gtk::prelude::*;
            let parent = app_clone
                .get_webview_window("main")
                .and_then(|w| w.gtk_window().ok());
            let dialog = gtk::FileChooserNative::new(
                Some("Select Files to Send to Phone"),
                parent.as_ref(),
                gtk::FileChooserAction::Open,
                Some("Send"),
                Some("Cancel"),
            );
            dialog.set_select_multiple(true);
            let res = dialog.run();
            let paths = if res == gtk::ResponseType::Accept {
                dialog
                    .filenames()
                    .into_iter()
                    .map(|p| p.to_string_lossy().to_string())
                    .collect()
            } else {
                Vec::new()
            };
            dialog.destroy();
            let _ = tx.send(paths);
        })
        .map_err(|e| format!("Failed to open file dialog: {e}"))?;

        return rx.await.map_err(|_| "File dialog closed".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let script = r#"
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Multiselect = $true
$d.Title = 'Select Files to Send to Phone'
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
    $d.FileNames | ForEach-Object { Write-Output $_ }
}
"#;
        let out = tokio::process::Command::new("powershell")
            .args(["-NoProfile", "-STA", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .await
            .map_err(|e| format!("Failed to open Windows file picker: {e}"))?;
        let text = String::from_utf8_lossy(&out.stdout);
        return Ok(text
            .lines()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string)
            .collect());
    }

    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        let _ = app;
        Err("File picker unsupported on this platform; drag and drop files instead.".into())
    }
}

#[tauri::command]
pub async fn pick_download_folder(app: AppHandle) -> Result<Option<String>, String> {
    #[cfg(target_os = "linux")]
    {
        let current = effective_download_dir(&app);
        let (tx, rx) = tokio::sync::oneshot::channel::<Option<String>>();
        let app_clone = app.clone();
        app.run_on_main_thread(move || {
            use gtk::prelude::*;
            let parent = app_clone
                .get_webview_window("main")
                .and_then(|w| w.gtk_window().ok());
            let dialog = gtk::FileChooserNative::new(
                Some("Choose Seam Download Folder"),
                parent.as_ref(),
                gtk::FileChooserAction::SelectFolder,
                Some("Select Folder"),
                Some("Cancel"),
            );
            let _ = dialog.set_current_folder(&current);
            let res = dialog.run();
            let chosen = if res == gtk::ResponseType::Accept {
                dialog.filename().map(|p| p.to_string_lossy().to_string())
            } else {
                None
            };
            dialog.destroy();
            let _ = tx.send(chosen);
        })
        .map_err(|e| format!("Failed to open folder dialog: {e}"))?;

        return rx.await.map_err(|_| "Folder dialog closed".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let script = r#"
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.FolderBrowserDialog
$d.Description = 'Choose Seam Download Folder'
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
    Write-Output $d.SelectedPath
}
"#;
        let out = tokio::process::Command::new("powershell")
            .args(["-NoProfile", "-STA", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .await
            .map_err(|e| format!("Failed to open folder picker: {e}"))?;
        let chosen = String::from_utf8_lossy(&out.stdout).trim().to_string();
        return Ok(if chosen.is_empty() { None } else { Some(chosen) });
    }

    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        let _ = app;
        Err("Folder picker unsupported on this platform".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_traversal_and_unsafe_filenames() {
        assert_eq!(sanitize_filename("../../etc/passwd"), "passwd");
        assert_eq!(sanitize_filename(r"C:\Users\me\secret:*.png"), "secret__.png");
        assert_eq!(sanitize_filename(".."), "transfer.bin");
        assert_eq!(sanitize_filename("   ...  "), "transfer.bin");
        assert_eq!(sanitize_filename("CON.txt"), "_CON.txt");
        assert_eq!(sanitize_filename("گزارش طراحی ۲۰۲۶.pdf"), "گزارش طراحی ۲۰۲۶.pdf");
    }

    #[test]
    fn deduplicates_existing_filenames() {
        let dir = std::env::temp_dir().join(format!("seam_dedup_{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();

        let p0 = deduplicate_path(&dir, "photo.jpg");
        assert_eq!(p0.file_name().unwrap().to_str().unwrap(), "photo.jpg");
        std::fs::write(&p0, b"a").unwrap();

        let p1 = deduplicate_path(&dir, "photo.jpg");
        assert_eq!(p1.file_name().unwrap().to_str().unwrap(), "photo (1).jpg");
        std::fs::write(&p1, b"b").unwrap();

        let p2 = deduplicate_path(&dir, "photo.jpg");
        assert_eq!(p2.file_name().unwrap().to_str().unwrap(), "photo (2).jpg");

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn formats_human_sizes_cleanly() {
        assert_eq!(format_bytes(512), "512 B");
        assert_eq!(format_bytes(2048), "2.0 KB");
        assert_eq!(format_bytes(14_889_779), "14.2 MB");
    }
}
