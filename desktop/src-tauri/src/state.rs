//! Shared application state.

use crate::bluetooth::BluetoothManager;
use crate::clipboard::ClipboardHandle;
use crate::events;
use crate::files::FileTransferManager;
use crate::mdns::MdnsHandle;
use crate::protocol::{
    close_code, now_ms, ActiveTransport, AuthPayload, CallStateChangedPayload,
    DeviceStatusPayload, Envelope,
};
use crate::scrcpy::MirrorManager;
use crate::settings::{AppLanguage, Identity, Settings, Store};
use crate::usb_bridge::UsbBridgeManager;
use parking_lot::{Mutex, RwLock};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::OnceLock;
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::mpsc::UnboundedSender;

/// Frames queued to a connection's writer task.
#[derive(Debug)]
pub enum Outbound {
    Packet(String),
    Close(u16, String),
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DeviceInfo {
    pub id: String,
    pub name: String,
    pub model: Option<String>,
    pub platform: String,
    pub os_version: Option<String>,
    pub app_version: Option<String>,
}

impl From<&AuthPayload> for DeviceInfo {
    fn from(a: &AuthPayload) -> Self {
        Self {
            id: a.device_id.clone(),
            name: a.device_name.clone(),
            model: a.model.clone(),
            platform: a.platform.clone(),
            os_version: a.os_version.clone(),
            app_version: a.app_version.clone(),
        }
    }
}

pub struct ActiveConnection {
    pub id: u64,
    pub device: DeviceInfo,
    pub status: Option<DeviceStatusPayload>,
    pub tx: UnboundedSender<Outbound>,
    pub active_transport: ActiveTransport,
    pub remote_addr: Option<String>,
    pub connected_at: i64,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionSnapshot {
    pub connected: bool,
    pub device: Option<DeviceInfo>,
    pub device_status: Option<DeviceStatusPayload>,
    pub active_transport: Option<ActiveTransport>,
    pub remote_addr: Option<String>,
    pub connected_at: Option<i64>,
}

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ServerStatus {
    pub running: bool,
    pub port: u16,
    pub error: Option<String>,
}

#[derive(Debug, Clone)]
pub struct RecentReply {
    pub reply_text: String,
    pub prev_body: String,
    pub ts_ms: i64,
}

pub struct AppState {
    pub store: Store,
    pub settings: RwLock<Settings>,
    pub audio_prefs: RwLock<crate::audio::AudioPreferences>,
    pub identity: RwLock<Identity>,
    pub conn: Mutex<Option<ActiveConnection>>,
    pub server_task: Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
    pub server_status: RwLock<ServerStatus>,
    pub mdns: Mutex<Option<MdnsHandle>>,
    pub clipboard: OnceLock<ClipboardHandle>,
    pub toasts: Mutex<Vec<events::NotificationEvent>>,
    pub active_call: Mutex<Option<CallStateChangedPayload>>,
    pub last_emitted_conn: Mutex<Option<ConnectionSnapshot>>,
    pub recent_replies: Mutex<HashMap<String, RecentReply>>,
    pub icon_path: Option<std::path::PathBuf>,
    pub mirror: MirrorManager,
    pub files: FileTransferManager,
    pub usb_bridge: UsbBridgeManager,
    pub bluetooth: BluetoothManager,
    next_conn_id: AtomicU64,
}

impl AppState {
    pub fn new(
        store: Store,
        settings: Settings,
        identity: Identity,
        icon_path: Option<std::path::PathBuf>,
    ) -> Self {
        let port = settings.port;
        let auto_bridge = settings.usb_auto_bridge;
        let files = FileTransferManager::new(store.dir().to_path_buf());
        Self {
            store,
            settings: RwLock::new(settings),
            audio_prefs: RwLock::new(crate::audio::AudioPreferences::default()),
            identity: RwLock::new(identity),
            conn: Mutex::new(None),
            server_task: Mutex::new(None),
            server_status: RwLock::new(ServerStatus::default()),
            mdns: Mutex::new(None),
            clipboard: OnceLock::new(),
            toasts: Mutex::new(Vec::new()),
            active_call: Mutex::new(None),
            last_emitted_conn: Mutex::new(None),
            recent_replies: Mutex::new(HashMap::new()),
            icon_path,
            mirror: MirrorManager::new(),
            files,
            usb_bridge: UsbBridgeManager::new(port, auto_bridge),
            bluetooth: BluetoothManager::new(),
            next_conn_id: AtomicU64::new(1),
        }
    }

    pub fn settings(&self) -> Settings {
        self.settings.read().clone()
    }

    pub fn snapshot(&self) -> ConnectionSnapshot {
        match &*self.conn.lock() {
            Some(c) => ConnectionSnapshot {
                connected: true,
                device: Some(c.device.clone()),
                device_status: c.status.clone(),
                active_transport: Some(c.active_transport),
                remote_addr: c.remote_addr.clone(),
                connected_at: Some(c.connected_at),
            },
            None => ConnectionSnapshot {
                connected: false,
                device: None,
                device_status: None,
                active_transport: None,
                remote_addr: None,
                connected_at: None,
            },
        }
    }

    /// Register a freshly authenticated connection, replacing any previous one.
    pub fn register_connection(
        &self,
        app: &AppHandle,
        device: DeviceInfo,
        tx: UnboundedSender<Outbound>,
        active_transport: ActiveTransport,
        remote_addr: Option<String>,
    ) -> u64 {
        let id = self.next_conn_id.fetch_add(1, Ordering::Relaxed);
        let previous = self.conn.lock().replace(ActiveConnection {
            id,
            device,
            status: None,
            tx,
            active_transport,
            remote_addr,
            connected_at: now_ms(),
        });
        if let Some(prev) = previous {
            let _ = prev
                .tx
                .send(Outbound::Close(close_code::REPLACED, "replaced".into()));
        }
        self.emit_connection(app);
        id
    }

    /// Remove the connection if it is still the active one.
    pub fn unregister_connection(&self, app: &AppHandle, conn_id: u64) {
        let removed = {
            let mut guard = self.conn.lock();
            if guard.as_ref().is_some_and(|c| c.id == conn_id) {
                guard.take()
            } else {
                None
            }
        };
        if removed.is_some() {
            if let Some(mut call) = self.active_call.lock().take() {
                call.state = "idle".to_string();
                let _ = app.emit(events::CALL_STATE_CHANGED, call);
            }
            crate::files::on_device_disconnected(app);
            self.emit_connection(app);
        }
    }

    /// Close the active connection (if any).
    pub fn disconnect(&self, app: &AppHandle, code: u16, reason: &str) -> bool {
        let removed = self.conn.lock().take();
        match removed {
            Some(c) => {
                if let Some(mut call) = self.active_call.lock().take() {
                    call.state = "idle".to_string();
                    let _ = app.emit(events::CALL_STATE_CHANGED, call);
                }
                crate::files::on_device_disconnected(app);
                let _ = c.tx.send(Outbound::Close(code, reason.to_string()));
                self.emit_connection(app);
                true
            }
            None => false,
        }
    }

    pub fn set_device_status(&self, app: &AppHandle, status: DeviceStatusPayload) {
        let changed = {
            let mut guard = self.conn.lock();
            if let Some(c) = guard.as_mut() {
                if c.status.as_ref() == Some(&status) {
                    false
                } else {
                    c.status = Some(status.clone());
                    true
                }
            } else {
                false
            }
        };
        if changed {
            let _ = app.emit(events::DEVICE_STATUS, status);
        }
    }

    /// Send a packet to the active phone.
    pub fn send(&self, kind: &str, payload: impl Serialize) -> Result<(), String> {
        let guard = self.conn.lock();
        let conn = guard.as_ref().ok_or_else(|| "No device connected".to_string())?;
        conn.tx
            .send(Outbound::Packet(Envelope::new(kind, payload).to_json()))
            .map_err(|_| "Connection is closing".to_string())
    }

    pub fn emit_connection(&self, app: &AppHandle) {
        let snap = self.snapshot();
        if let Some(tray) = app.tray_by_id(crate::tray::TRAY_ID) {
            let lang = self.settings().language;
            let tip = match (&snap.device, snap.active_transport, lang) {
                (Some(d), Some(tr), AppLanguage::Fa) => {
                    format!("Seam — متصل به {} ({})", d.name, tr.label())
                }
                (Some(d), None, AppLanguage::Fa) => format!("Seam — متصل به {}", d.name),
                (None, _, AppLanguage::Fa) => "Seam — دستگاهی متصل نیست".to_string(),
                (Some(d), Some(tr), AppLanguage::En) => {
                    format!("Seam — Connected to {} ({})", d.name, tr.label())
                }
                (Some(d), None, AppLanguage::En) => format!("Seam — Connected to {}", d.name),
                (None, _, AppLanguage::En) => "Seam — No device connected".to_string(),
            };
            let _ = tray.set_tooltip(Some(tip));
        }
        let changed = {
            let mut guard = self.last_emitted_conn.lock();
            if guard.as_ref() == Some(&snap) {
                false
            } else {
                *guard = Some(snap.clone());
                true
            }
        };
        if changed {
            let _ = app.emit(events::CONNECTION_STATE, snap);
        }
    }

    pub fn set_server_status(&self, app: &AppHandle, status: ServerStatus) {
        let changed = {
            let mut guard = self.server_status.write();
            if *guard == status {
                false
            } else {
                *guard = status.clone();
                true
            }
        };
        if changed {
            let _ = app.emit(events::SERVER_STATE, status);
        }
    }
}

/// Convenience accessor.
pub fn state(app: &AppHandle) -> tauri::State<'_, AppState> {
    app.state::<AppState>()
}
