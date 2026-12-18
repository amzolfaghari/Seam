//! USB Auto-Bridge via `adb reverse tcp:<port> tcp:<port>` so Android can connect
//! directly over a plain USB cable at 127.0.0.1:<port> with zero Wi-Fi required.

use crate::events;
use crate::scrcpy::{
    configure_std_cmd, parse_adb_devices, resolve_adb, run_adb_raw, run_adb_text, AdbDevice,
};
use crate::settings::ConnectionMode;
use crate::state::state;
use parking_lot::{Mutex, RwLock};
use serde::Serialize;
use std::collections::HashMap;
use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::Notify;

const USB_WATCH_INTERVAL: Duration = Duration::from_secs(3);

#[derive(Debug, Clone, Serialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UsbBridgeStatus {
    pub adb_available: bool,
    pub auto_bridge_enabled: bool,
    pub active_port: u16,
    pub usb_devices: Vec<AdbDevice>,
    pub bridged_serials: Vec<String>,
    pub last_error: Option<String>,
}

pub struct UsbBridgeManager {
    status: RwLock<UsbBridgeStatus>,
    bridged: Mutex<HashMap<String, u16>>,
    wake: Arc<Notify>,
}

impl UsbBridgeManager {
    pub fn new(port: u16, auto_bridge_enabled: bool) -> Self {
        Self {
            status: RwLock::new(UsbBridgeStatus {
                adb_available: false,
                auto_bridge_enabled,
                active_port: port,
                usb_devices: Vec::new(),
                bridged_serials: Vec::new(),
                last_error: None,
            }),
            bridged: Mutex::new(HashMap::new()),
            wake: Arc::new(Notify::new()),
        }
    }
}

fn has_reverse_for_port(reverse_list_out: &str, port: u16) -> bool {
    let needle = format!("tcp:{port}");
    reverse_list_out.lines().any(|line| {
        let mut tokens = line.split_whitespace();
        let Some(_scope) = tokens.next() else {
            return false;
        };
        let Some(remote) = tokens.next() else {
            return false;
        };
        let Some(local) = tokens.next() else {
            return false;
        };
        remote == needle && local == needle
    })
}

async fn query_reverse_active(adb: &std::path::PathBuf, serial: &str, port: u16) -> bool {
    let Ok(out) = run_adb_raw(adb, &["-s", serial, "reverse", "--list"]).await else {
        return false;
    };
    if !out.status.success() {
        return false;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    has_reverse_for_port(&text, port)
}

async fn apply_reverse_for_serial(serial: &str, port: u16) -> Result<(), String> {
    let spec = format!("tcp:{port}");
    run_adb_text(&["-s", serial, "reverse", &spec, &spec]).await?;
    Ok(())
}

async fn remove_reverse_for_serial(serial: &str, port: u16) -> Result<(), String> {
    let spec = format!("tcp:{port}");
    run_adb_text(&["-s", serial, "reverse", "--remove", &spec]).await?;
    Ok(())
}

fn update_and_emit(app: &AppHandle, next: UsbBridgeStatus) {
    let st = state(app);
    let changed = {
        let mut guard = st.usb_bridge.status.write();
        if *guard == next {
            false
        } else {
            *guard = next.clone();
            true
        }
    };
    if changed {
        let _ = app.emit(events::USB_BRIDGE_CHANGED, next);
    }
}

async fn refresh_and_reconcile(
    app: &AppHandle,
    explicit_bridge_target: Option<Option<String>>,
) -> Result<UsbBridgeStatus, String> {
    let st = state(app);
    let settings = st.settings();
    let port = settings.port;
    let mode_allows_usb = matches!(
        settings.connection_mode,
        ConnectionMode::Auto | ConnectionMode::Usb
    );
    let auto_bridge = settings.usb_auto_bridge;

    let (adb_path, adb_ver) = resolve_adb().await;
    if adb_ver.is_none() {
        let status = UsbBridgeStatus {
            adb_available: false,
            auto_bridge_enabled: auto_bridge,
            active_port: port,
            usb_devices: Vec::new(),
            bridged_serials: Vec::new(),
            last_error: None,
        };
        update_and_emit(app, status.clone());
        if explicit_bridge_target.is_some() {
            return Err("adb executable was not found in PATH or Android SDK paths".into());
        }
        return Ok(status);
    }

    let devices_out = match run_adb_raw(&adb_path, &["devices", "-l"]).await {
        Ok(out) if out.status.success() => String::from_utf8_lossy(&out.stdout).to_string(),
        Ok(out) => {
            let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
            let status = UsbBridgeStatus {
                adb_available: true,
                auto_bridge_enabled: auto_bridge,
                active_port: port,
                usb_devices: Vec::new(),
                bridged_serials: Vec::new(),
                last_error: if err.is_empty() {
                    Some("adb devices failed".into())
                } else {
                    Some(err.clone())
                },
            };
            update_and_emit(app, status.clone());
            if explicit_bridge_target.is_some() {
                return Err(err);
            }
            return Ok(status);
        }
        Err(e) => {
            let status = UsbBridgeStatus {
                adb_available: true,
                auto_bridge_enabled: auto_bridge,
                active_port: port,
                usb_devices: Vec::new(),
                bridged_serials: Vec::new(),
                last_error: Some(e.clone()),
            };
            update_and_emit(app, status.clone());
            if explicit_bridge_target.is_some() {
                return Err(e);
            }
            return Ok(status);
        }
    };

    let usb_devices: Vec<AdbDevice> = parse_adb_devices(&devices_out)
        .into_iter()
        .filter(|d| d.transport == "usb")
        .collect();

    let authorized: Vec<String> = usb_devices
        .iter()
        .filter(|d| d.state == "device")
        .map(|d| d.serial.clone())
        .collect();

    let mut last_error: Option<String> = None;

    if let Some(target_opt) = explicit_bridge_target {
        let targets: Vec<String> = match target_opt
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
        {
            Some(exact) => {
                if !authorized.contains(&exact) {
                    return Err(format!("USB device `{exact}` is not authorized/ready"));
                }
                vec![exact]
            }
            None => {
                if authorized.is_empty() {
                    return Err(
                        "No authorized USB Android device found. Plug in your phone and enable USB Debugging."
                            .into(),
                    );
                }
                authorized.clone()
            }
        };

        for serial in targets {
            apply_reverse_for_serial(&serial, port).await?;
            st.usb_bridge.bridged.lock().insert(serial, port);
        }
    } else if mode_allows_usb && auto_bridge {
        for serial in &authorized {
            if !query_reverse_active(&adb_path, serial, port).await {
                match apply_reverse_for_serial(serial, port).await {
                    Ok(()) => {
                        log::info!("USB Auto-Bridge enabled `adb -s {serial} reverse tcp:{port}`");
                        st.usb_bridge.bridged.lock().insert(serial.clone(), port);
                    }
                    Err(e) => {
                        last_error = Some(e);
                    }
                }
            }
        }
    }

    let mut bridged_serials = Vec::new();
    for serial in &authorized {
        if query_reverse_active(&adb_path, serial, port).await {
            bridged_serials.push(serial.clone());
            st.usb_bridge.bridged.lock().insert(serial.clone(), port);
        }
    }
    bridged_serials.sort();

    // Prune disconnected serials from local tracking map.
    st.usb_bridge
        .bridged
        .lock()
        .retain(|serial, _| authorized.contains(serial));

    let status = UsbBridgeStatus {
        adb_available: true,
        auto_bridge_enabled: auto_bridge,
        active_port: port,
        usb_devices,
        bridged_serials,
        last_error,
    };
    update_and_emit(app, status.clone());
    Ok(status)
}

pub fn spawn_watcher(app: AppHandle) {
    let wake = state(&app).usb_bridge.wake.clone();
    tauri::async_runtime::spawn(async move {
        let _ = refresh_and_reconcile(&app, None).await;
        loop {
            tokio::select! {
                _ = tokio::time::sleep(USB_WATCH_INTERVAL) => {}
                _ = wake.notified() => {}
            }
            let _ = refresh_and_reconcile(&app, None).await;
        }
    });
}

pub fn reconcile(app: &AppHandle) {
    state(app).usb_bridge.wake.notify_one();
}

/// Best-effort synchronous cleanup of `adb reverse` tunnels we created before process exit.
pub fn cleanup_all_sync(app: &AppHandle) {
    let st = state(app);
    let pairs: Vec<(String, u16)> = {
        let mut guard = st.usb_bridge.bridged.lock();
        guard.drain().collect()
    };
    if pairs.is_empty() {
        return;
    }
    let adb = crate::scrcpy::adb_candidates()
        .into_iter()
        .find(|p| p.exists() || p.as_os_str() == "adb" || p.as_os_str() == "adb.exe");
    let Some(adb_bin) = adb else {
        return;
    };
    for (serial, port) in pairs {
        let spec = format!("tcp:{port}");
        let mut cmd = std::process::Command::new(&adb_bin);
        cmd.args(["-s", &serial, "reverse", "--remove", &spec])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        configure_std_cmd(&mut cmd);
        let _ = cmd.status();
    }
}

// ────────────────────────────── Tauri Commands ──────────────────────────────

#[tauri::command]
pub async fn get_usb_bridge_status(app: AppHandle) -> Result<UsbBridgeStatus, String> {
    refresh_and_reconcile(&app, None).await
}

#[tauri::command]
pub async fn set_usb_auto_bridge(
    app: AppHandle,
    enabled: bool,
) -> Result<UsbBridgeStatus, String> {
    let st = state(&app);
    let mut next = st.settings();
    next.usb_auto_bridge = enabled;
    st.store.save_settings(&next)?;
    *st.settings.write() = next.clone();
    let _ = app.emit(events::SETTINGS_CHANGED, &next);
    refresh_and_reconcile(&app, None).await
}

#[tauri::command]
pub async fn setup_usb_reverse(
    app: AppHandle,
    serial: Option<String>,
) -> Result<UsbBridgeStatus, String> {
    refresh_and_reconcile(&app, Some(serial)).await
}

#[tauri::command]
pub async fn remove_usb_reverse(
    app: AppHandle,
    serial: Option<String>,
) -> Result<UsbBridgeStatus, String> {
    let st = state(&app);
    let port = st.settings().port;
    let targets: Vec<String> = match serial.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
        Some(s) => vec![s],
        None => st.usb_bridge.status.read().bridged_serials.clone(),
    };
    for s in targets {
        let _ = remove_reverse_for_serial(&s, port).await;
        st.usb_bridge.bridged.lock().remove(&s);
    }
    refresh_and_reconcile(&app, None).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_exact_adb_reverse_line() {
        let sample = "UsbFfs tcp:51820 tcp:51820\nhost-12 tcp:9000 tcp:9000\n";
        assert!(has_reverse_for_port(sample, 51820));
        assert!(!has_reverse_for_port(sample, 51821));
    }
}
