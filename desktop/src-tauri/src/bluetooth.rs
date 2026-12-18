//! Bluetooth Classic RFCOMM / SPP transport (`8f3c6a10-4b2e-4c9d-9a71-50756c73654c`)
//! using 4-byte big-endian length-prefixed UTF-8 JSON frames carrying the shared Seam protocol.

use crate::events;
use crate::server;
use crate::settings::{ConnectionMode, Settings};
use crate::state::state;
use parking_lot::{Mutex, RwLock};
use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PairedBluetoothDevice {
    pub address: String,
    pub name: String,
    pub connected: bool,
}

#[derive(Debug, Clone, Serialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BluetoothStatus {
    pub supported: bool,
    pub available: bool,
    pub powered: bool,
    pub listening: bool,
    pub adapter_name: Option<String>,
    pub address: Option<String>,
    pub paired_devices: Vec<PairedBluetoothDevice>,
    pub message: Option<String>,
}

pub struct BluetoothManager {
    status: RwLock<BluetoothStatus>,
    cached_mac: RwLock<Option<String>>,
    #[cfg(target_os = "linux")]
    listener_task: Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
    #[cfg(not(target_os = "linux"))]
    _phantom: Mutex<()>,
}

impl BluetoothManager {
    pub fn new() -> Self {
        Self {
            status: RwLock::new(BluetoothStatus {
                supported: cfg!(target_os = "linux"),
                ..Default::default()
            }),
            cached_mac: RwLock::new(None),
            #[cfg(target_os = "linux")]
            listener_task: Mutex::new(None),
            #[cfg(not(target_os = "linux"))]
            _phantom: Mutex::new(()),
        }
    }

    pub fn cached_address(&self) -> Option<String> {
        self.cached_mac.read().clone()
    }
}

/// Encode one JSON payload with a 4-byte big-endian unsigned byte-length prefix.
pub fn encode_frame(json: &str) -> Result<Vec<u8>, String> {
    let bytes = json.as_bytes();
    if bytes.is_empty() || bytes.len() > server::MAX_FRAME {
        return Err(format!("Bluetooth frame length {} out of bounds", bytes.len()));
    }
    let mut out = Vec::with_capacity(4 + bytes.len());
    out.extend_from_slice(&(bytes.len() as u32).to_be_bytes());
    out.extend_from_slice(bytes);
    Ok(out)
}

/// Read one 4-byte big-endian length-prefixed UTF-8 JSON frame from any async reader.
pub async fn read_frame<R: AsyncRead + Unpin>(reader: &mut R) -> Result<String, String> {
    let mut len_buf = [0u8; 4];
    reader
        .read_exact(&mut len_buf)
        .await
        .map_err(|e| format!("stream closed: {e}"))?;
    let len = u32::from_be_bytes(len_buf) as usize;
    if len == 0 || len > server::MAX_FRAME {
        return Err(format!("invalid frame size {len}"));
    }
    let mut payload = vec![0u8; len];
    reader
        .read_exact(&mut payload)
        .await
        .map_err(|e| format!("truncated frame: {e}"))?;
    String::from_utf8(payload).map_err(|e| format!("non-UTF8 frame: {e}"))
}

pub async fn write_frame<W: AsyncWrite + Unpin>(writer: &mut W, json: &str) -> Result<(), String> {
    let buf = encode_frame(json)?;
    writer
        .write_all(&buf)
        .await
        .map_err(|e| format!("write failed: {e}"))?;
    writer
        .flush()
        .await
        .map_err(|e| format!("flush failed: {e}"))
}

#[cfg(target_os = "linux")]
mod platform {
    use super::*;
    use crate::commands;
    use crate::handlers::handle_incoming;
    use crate::protocol::{
        close_code, kind, ActiveTransport, Envelope, ErrorPayload, PingPayload, PULSELINK_SPP_UUID,
    };
    use crate::state::{DeviceInfo, Outbound};
    use futures_util::StreamExt;
    use std::time::Duration;
    use tokio::sync::mpsc;
    use tokio::time::timeout;

    fn update_status(app: &AppHandle, next: BluetoothStatus) {
        let st = state(app);
        let mac_changed = {
            let prev_mac = st.bluetooth.cached_mac.read().clone();
            if next.address != prev_mac {
                *st.bluetooth.cached_mac.write() = next.address.clone();
                true
            } else {
                false
            }
        };
        let status_changed = {
            let mut guard = st.bluetooth.status.write();
            if *guard == next {
                false
            } else {
                *guard = next.clone();
                true
            }
        };
        if status_changed {
            let _ = app.emit(events::BLUETOOTH_STATUS_CHANGED, next);
        }
        if mac_changed {
            let info = commands::pairing_info(&st);
            let _ = app.emit(events::PAIRING_CHANGED, info);
        }
    }

    pub async fn query_status(app: &AppHandle, listening_override: Option<bool>) -> BluetoothStatus {
        let listening = listening_override
            .unwrap_or_else(|| state(app).bluetooth.listener_task.lock().is_some());

        let session = match bluer::Session::new().await {
            Ok(s) => s,
            Err(e) => {
                let st = BluetoothStatus {
                    supported: true,
                    available: false,
                    powered: false,
                    listening: false,
                    adapter_name: None,
                    address: None,
                    paired_devices: Vec::new(),
                    message: Some(format!("BlueZ daemon unavailable: {e}")),
                };
                update_status(app, st.clone());
                return st;
            }
        };

        let adapter = match session.default_adapter().await {
            Ok(a) => a,
            Err(e) => {
                let st = BluetoothStatus {
                    supported: true,
                    available: false,
                    powered: false,
                    listening: false,
                    adapter_name: None,
                    address: None,
                    paired_devices: Vec::new(),
                    message: Some(format!("No Bluetooth adapter found: {e}")),
                };
                update_status(app, st.clone());
                return st;
            }
        };

        let powered = adapter.is_powered().await.unwrap_or(false);
        let address = adapter.address().await.ok().map(|a| a.to_string());
        let adapter_name = adapter
            .alias()
            .await
            .ok()
            .or_else(|| Some(adapter.name().to_string()));

        let mut paired_devices = Vec::new();
        if let Ok(addrs) = adapter.device_addresses().await {
            for addr in addrs {
                if let Ok(dev) = adapter.device(addr) {
                    if dev.is_paired().await.unwrap_or(false) {
                        let name = dev
                            .alias()
                            .await
                            .ok()
                            .filter(|s| !s.trim().is_empty())
                            .unwrap_or_else(|| addr.to_string());
                        let connected = dev.is_connected().await.unwrap_or(false);
                        paired_devices.push(PairedBluetoothDevice {
                            address: addr.to_string(),
                            name,
                            connected,
                        });
                    }
                }
            }
        }
        paired_devices.sort_by(|a, b| {
            b.connected
                .cmp(&a.connected)
                .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });

        let msg = if !powered {
            Some("Bluetooth adapter is powered off. Turn on Bluetooth in OS settings.".into())
        } else {
            None
        };

        let status = BluetoothStatus {
            supported: true,
            available: true,
            powered,
            listening: listening && powered,
            adapter_name,
            address,
            paired_devices,
            message: msg,
        };
        update_status(app, status.clone());
        status
    }

    pub fn reconcile(app: &AppHandle) {
        let st = state(app);
        let mode = st.settings().connection_mode;
        let should_listen = matches!(mode, ConnectionMode::Auto | ConnectionMode::Bluetooth);

        if !should_listen {
            if let Some(task) = st.bluetooth.listener_task.lock().take() {
                task.abort();
            }
            let h = app.clone();
            tauri::async_runtime::spawn(async move {
                let _ = query_status(&h, Some(false)).await;
            });
            return;
        }

        let mut task_guard = st.bluetooth.listener_task.lock();
        if task_guard.is_some() {
            let h = app.clone();
            tauri::async_runtime::spawn(async move {
                let _ = query_status(&h, Some(true)).await;
            });
            return;
        }

        let handle = app.clone();
        let task = tauri::async_runtime::spawn(async move {
            run_profile_supervisor(handle).await;
        });
        *task_guard = Some(task);
    }

    async fn run_profile_supervisor(app: AppHandle) {
        let Ok(uuid) = uuid::Uuid::parse_str(PULSELINK_SPP_UUID) else {
            return;
        };

        loop {
            let still_wanted = matches!(
                state(&app).settings().connection_mode,
                ConnectionMode::Auto | ConnectionMode::Bluetooth
            );
            if !still_wanted {
                let _ = query_status(&app, Some(false)).await;
                break;
            }

            let session = match bluer::Session::new().await {
                Ok(s) => s,
                Err(e) => {
                    log::debug!("BlueZ session unavailable: {e}");
                    let _ = query_status(&app, Some(false)).await;
                    tokio::time::sleep(Duration::from_secs(5)).await;
                    continue;
                }
            };

            let status = query_status(&app, Some(false)).await;
            if !status.available || !status.powered {
                tokio::time::sleep(Duration::from_secs(5)).await;
                continue;
            }

            let profile = bluer::rfcomm::Profile {
                uuid,
                name: Some("Seam".to_string()),
                service: Some(uuid),
                role: Some(bluer::rfcomm::Role::Server),
                require_authentication: Some(false),
                require_authorization: Some(false),
                auto_connect: Some(false),
                ..Default::default()
            };

            match session.register_profile(profile).await {
                Ok(mut profile_handle) => {
                    log::info!("Bluetooth RFCOMM SPP server listening ({PULSELINK_SPP_UUID})");
                    let _ = query_status(&app, Some(true)).await;

                    while let Some(req) = profile_handle.next().await {
                        let peer_addr = req.device().to_string();
                        let mode_now = state(&app).settings().connection_mode;
                        if !matches!(mode_now, ConnectionMode::Auto | ConnectionMode::Bluetooth) {
                            req.reject(bluer::rfcomm::ReqError::Rejected);
                            continue;
                        }
                        match req.accept() {
                            Ok(stream) => {
                                let h = app.clone();
                                tauri::async_runtime::spawn(async move {
                                    if let Err(e) =
                                        handle_rfcomm_client(h, stream, peer_addr.clone()).await
                                    {
                                        log::info!("Bluetooth client {peer_addr} ended: {e}");
                                    }
                                });
                            }
                            Err(e) => {
                                log::warn!("failed accepting RFCOMM request from {peer_addr}: {e}");
                            }
                        }
                    }

                    log::info!("Bluetooth RFCOMM profile stream ended; retrying");
                    let _ = query_status(&app, Some(false)).await;
                }
                Err(e) => {
                    log::warn!("failed to register BlueZ SPP profile: {e}");
                    let mut st = query_status(&app, Some(false)).await;
                    st.message = Some(format!("Bluetooth profile registration failed: {e}"));
                    update_status(&app, st);
                    tokio::time::sleep(Duration::from_secs(5)).await;
                }
            }
        }
    }

    async fn handle_rfcomm_client(
        app: AppHandle,
        stream: bluer::rfcomm::Stream,
        peer_addr: String,
    ) -> Result<(), String> {
        let (mut reader, mut writer_io) = tokio::io::split(stream);

        // ── 1. Authentication (same JSON auth handshake over length-prefixed frames) ──
        let first_json = match timeout(server::AUTH_TIMEOUT, read_frame(&mut reader)).await {
            Err(_) => return Err("auth timeout".into()),
            Ok(Err(e)) => return Err(format!("closed before auth: {e}")),
            Ok(Ok(s)) => s,
        };

        let auth = match server::verify_auth_frame(&app, &first_json) {
            Ok(a) => a,
            Err((_code, reason_slug, err_msg)) => {
                let reject = server::build_auth_result_json(&app, false, Some(reason_slug));
                let _ = write_frame(&mut writer_io, &reject).await;
                let _ = writer_io.shutdown().await;
                return Err(err_msg);
            }
        };

        let accept_json = server::build_auth_result_json(&app, true, None);
        write_frame(&mut writer_io, &accept_json).await?;

        // ── 2. Unified Session Registration ────────────────────────────────────────────
        let (tx, mut rx) = mpsc::unbounded_channel::<Outbound>();
        let conn_id = state(&app).register_connection(
            &app,
            DeviceInfo::from(&auth),
            tx.clone(),
            ActiveTransport::Bluetooth,
            Some(peer_addr.clone()),
        );
        log::info!(
            "device `{}` connected via Bluetooth RFCOMM ({peer_addr})",
            auth.device_name
        );

        let writer_task = tauri::async_runtime::spawn(async move {
            while let Some(out) = rx.recv().await {
                match out {
                    Outbound::Packet(json) => {
                        if write_frame(&mut writer_io, &json).await.is_err() {
                            break;
                        }
                    }
                    Outbound::Close(code, reason) => {
                        if code == close_code::TOKEN_REVOKED {
                            let err = Envelope::new(
                                kind::ERROR,
                                ErrorPayload {
                                    code: "token_revoked".into(),
                                    message: Some(reason),
                                    reference: None,
                                },
                            );
                            let _ = write_frame(&mut writer_io, &err.to_json()).await;
                        }
                        break;
                    }
                }
            }
            let _ = writer_io.shutdown().await;
        });

        let hb_tx = tx.clone();
        drop(tx);
        let heartbeat = tauri::async_runtime::spawn(async move {
            let mut nonce: u64 = 0;
            let mut ticker = tokio::time::interval(server::PING_INTERVAL);
            ticker.tick().await;
            loop {
                ticker.tick().await;
                nonce += 1;
                let ping = Envelope::new(
                    kind::PING,
                    PingPayload {
                        nonce: Some(nonce.into()),
                    },
                );
                if hb_tx.send(Outbound::Packet(ping.to_json())).is_err() {
                    break;
                }
            }
        });

        let end_reason = loop {
            match timeout(server::IDLE_TIMEOUT, read_frame(&mut reader)).await {
                Err(_) => break "idle timeout".to_string(),
                Ok(Err(e)) => break e,
                Ok(Ok(frame_json)) => match serde_json::from_str::<Envelope>(&frame_json) {
                    Ok(env) => handle_incoming(&app, env),
                    Err(e) => log::warn!("malformed Bluetooth packet from {peer_addr}: {e}"),
                },
            }
        };

        heartbeat.abort();
        state(&app).unregister_connection(&app, conn_id);
        let _ = timeout(Duration::from_secs(2), writer_task).await;
        Err(end_reason)
    }
}

#[cfg(not(target_os = "linux"))]
mod platform {
    use super::*;

    pub async fn query_status(app: &AppHandle, _listening_override: Option<bool>) -> BluetoothStatus {
        let status = BluetoothStatus {
            supported: false,
            available: false,
            powered: false,
            listening: false,
            adapter_name: None,
            address: None,
            paired_devices: Vec::new(),
            message: Some(
                "Bluetooth RFCOMM server is supported on Linux (BlueZ). Use Wi-Fi or USB Cable on this OS."
                    .into(),
            ),
        };
        *state(app).bluetooth.status.write() = status.clone();
        status
    }

    pub fn reconcile(app: &AppHandle) {
        let h = app.clone();
        tauri::async_runtime::spawn(async move {
            let _ = query_status(&h, Some(false)).await;
        });
    }
}

pub fn reconcile(app: &AppHandle) {
    platform::reconcile(app);
}

// ────────────────────────────── Tauri Commands ──────────────────────────────

#[tauri::command]
pub async fn get_bluetooth_status(app: AppHandle) -> Result<BluetoothStatus, String> {
    Ok(platform::query_status(&app, None).await)
}

#[tauri::command]
pub async fn refresh_bluetooth_devices(app: AppHandle) -> Result<BluetoothStatus, String> {
    Ok(platform::query_status(&app, None).await)
}

#[tauri::command]
pub fn get_connection_mode(app: AppHandle) -> String {
    state(&app).settings().connection_mode.as_str().to_string()
}

#[tauri::command]
pub fn set_connection_mode(app: AppHandle, mode: String) -> Result<Settings, String> {
    let parsed = ConnectionMode::parse(&mode)?;
    let st = state(&app);
    let old = st.settings();
    let mut new = old.clone();
    new.connection_mode = parsed;
    let new = new.sanitized();
    st.store.save_settings(&new)?;
    *st.settings.write() = new.clone();

    if parsed != ConnectionMode::Auto {
        let mismatch = match (parsed, st.snapshot().active_transport) {
            (ConnectionMode::Wifi, Some(tr)) => tr != crate::protocol::ActiveTransport::Wifi,
            (ConnectionMode::Usb, Some(tr)) => tr != crate::protocol::ActiveTransport::Usb,
            (ConnectionMode::Bluetooth, Some(tr)) => {
                tr != crate::protocol::ActiveTransport::Bluetooth
            }
            _ => false,
        };
        if mismatch {
            st.disconnect(
                &app,
                crate::protocol::close_code::NORMAL,
                "connection mode changed",
            );
        }
    }

    crate::server::restart(&app);
    crate::mdns::refresh(&app);
    crate::usb_bridge::reconcile(&app);
    reconcile(&app);

    let _ = app.emit(events::SETTINGS_CHANGED, &new);
    let _ = app.emit(events::PAIRING_CHANGED, crate::commands::pairing_info(&st));
    Ok(new)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn round_trips_length_prefixed_frame_with_persian_utf8() {
        let payload = r#"{"v":1,"type":"notification_posted","id":"1","ts":123,"payload":{"text":"سلام دنیا 🚀"}}"#;
        let encoded = encode_frame(payload).expect("encode");
        let mut cursor = std::io::Cursor::new(encoded);
        let decoded = read_frame(&mut cursor).await.expect("decode");
        assert_eq!(decoded, payload);
    }

    #[tokio::test]
    async fn rejects_oversized_and_zero_length_frames() {
        let mut zero = std::io::Cursor::new(0u32.to_be_bytes().to_vec());
        assert!(read_frame(&mut zero).await.is_err());

        let mut huge = std::io::Cursor::new(((server::MAX_FRAME as u32) + 1).to_be_bytes().to_vec());
        assert!(read_frame(&mut huge).await.is_err());
    }
}
