//! ADB device management, wireless ADB switching, and managed `scrcpy` sessions.

use crate::events;
use crate::protocol::now_ms;
use crate::state::state;
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::net::Ipv4Addr;
use std::path::PathBuf;
use std::process::Stdio;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::{oneshot, watch};

const ADB_CMD_TIMEOUT: Duration = Duration::from_secs(7);

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn configure_tokio_cmd(cmd: &mut Command) {
    crate::host_cmd::sanitize_tokio_cmd(cmd);
}

pub(crate) fn configure_std_cmd(cmd: &mut std::process::Command) {
    crate::host_cmd::sanitize_std_cmd(cmd);
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MirrorToolsStatus {
    pub adb_available: bool,
    pub adb_version: Option<String>,
    pub scrcpy_available: bool,
    pub scrcpy_version: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AdbDevice {
    pub serial: String,
    pub state: String,
    pub transport: String,
    pub model: Option<String>,
    pub product: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScrcpyLaunchConfig {
    pub serial: String,
    pub max_size: Option<u32>,
    pub video_bit_rate: String,
    pub max_fps: u32,
    pub turn_screen_off: bool,
    pub stay_awake: bool,
    pub always_on_top: bool,
    pub forward_audio: bool,
    pub keyboard_mode: String,
    pub mode: String,
    pub app_package: Option<String>,
    pub window_title: Option<String>,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ScrcpyStatus {
    pub running: bool,
    pub serial: Option<String>,
    pub mode: Option<String>,
    pub app_package: Option<String>,
    pub started_at: Option<i64>,
    pub exit_code: Option<i32>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScrcpyLogEvent {
    pub level: String,
    pub line: String,
    pub timestamp: i64,
}

struct ManagedSession {
    session_id: u64,
    pid: Option<u32>,
    status: ScrcpyStatus,
    kill_tx: Option<oneshot::Sender<()>>,
    done_rx: watch::Receiver<bool>,
}

pub struct MirrorManager {
    sessions: Mutex<HashMap<String, ManagedSession>>,
    last_status: Mutex<ScrcpyStatus>,
    next_session_id: AtomicU64,
}

impl MirrorManager {
    pub fn new() -> Self {
        Self {
            sessions: Mutex::new(HashMap::new()),
            last_status: Mutex::new(ScrcpyStatus::default()),
            next_session_id: AtomicU64::new(1),
        }
    }
}

fn emit_log(app: &AppHandle, level: &str, line: impl Into<String>) {
    let _ = app.emit(
        events::SCRCPY_LOG,
        ScrcpyLogEvent {
            level: level.to_string(),
            line: line.into(),
            timestamp: now_ms(),
        },
    );
}

fn first_line(raw: &str) -> Option<String> {
    raw.lines()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .map(ToString::to_string)
}

async fn probe_version(bin: &PathBuf, arg: &str) -> Option<String> {
    let mut cmd = Command::new(bin);
    cmd.arg(arg)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    configure_tokio_cmd(&mut cmd);

    let out = match tokio::time::timeout(Duration::from_secs(3), cmd.output()).await {
        Ok(Ok(o)) => o,
        Ok(Err(e)) => {
            log::warn!("failed running {} {arg}: {e}", bin.display());
            return None;
        }
        Err(_) => {
            log::warn!("timed out running {} {arg}", bin.display());
            return None;
        }
    };
    let stdout = String::from_utf8_lossy(&out.stdout);
    let stderr = String::from_utf8_lossy(&out.stderr);
    if !out.status.success() {
        log::warn!(
            "{} {arg} exited with {:?}: {}",
            bin.display(),
            out.status.code(),
            stderr.trim()
        );
        return None;
    }
    first_line(&stdout).or_else(|| first_line(&stderr))
}

pub(crate) fn adb_candidates() -> Vec<PathBuf> {
    #[cfg(target_os = "windows")]
    let exe = "adb.exe";
    #[cfg(not(target_os = "windows"))]
    let exe = "adb";

    let mut extra = Vec::new();
    for var in ["ANDROID_HOME", "ANDROID_SDK_ROOT"] {
        if let Ok(sdk) = std::env::var(var) {
            extra.push(PathBuf::from(sdk).join("platform-tools").join(exe));
        }
    }

    #[cfg(target_os = "linux")]
    {
        extra.push(PathBuf::from("/opt/android-sdk/platform-tools/adb"));
        if let Ok(home) = std::env::var("HOME") {
            extra.push(PathBuf::from(home).join("Android/Sdk/platform-tools/adb"));
        }
    }

    #[cfg(target_os = "windows")]
    {
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            extra.push(PathBuf::from(local).join("Android\\Sdk\\platform-tools\\adb.exe"));
        }
    }

    if let Some(resolved) = crate::host_cmd::find_host_binary(exe, &extra) {
        extra.insert(0, resolved);
    }
    extra
}

fn scrcpy_candidates() -> Vec<PathBuf> {
    #[cfg(target_os = "windows")]
    let exe = "scrcpy.exe";
    #[cfg(not(target_os = "windows"))]
    let exe = "scrcpy";

    let mut extra = Vec::new();

    #[cfg(target_os = "windows")]
    {
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            extra.push(PathBuf::from(local).join("Microsoft\\WinGet\\Links\\scrcpy.exe"));
        }
        if let Ok(pf) = std::env::var("ProgramFiles") {
            extra.push(PathBuf::from(pf).join("scrcpy\\scrcpy.exe"));
        }
    }

    if let Some(resolved) = crate::host_cmd::find_host_binary(exe, &extra) {
        extra.insert(0, resolved);
    }
    extra
}

pub(crate) async fn resolve_adb() -> (PathBuf, Option<String>) {
    let mut seen = HashSet::new();
    for cand in adb_candidates() {
        if !seen.insert(cand.clone()) {
            continue;
        }
        if let Some(ver) = probe_version(&cand, "--version").await {
            return (cand, Some(ver));
        }
    }
    (PathBuf::from("adb"), None)
}

async fn resolve_scrcpy() -> (PathBuf, Option<String>) {
    let mut seen = HashSet::new();
    for cand in scrcpy_candidates() {
        if !seen.insert(cand.clone()) {
            continue;
        }
        if let Some(ver) = probe_version(&cand, "--version").await {
            return (cand, Some(ver));
        }
    }
    (PathBuf::from("scrcpy"), None)
}

pub(crate) async fn run_adb_raw(adb: &PathBuf, args: &[&str]) -> Result<std::process::Output, String> {
    let mut cmd = Command::new(adb);
    cmd.args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    configure_tokio_cmd(&mut cmd);

    tokio::time::timeout(ADB_CMD_TIMEOUT, cmd.output())
        .await
        .map_err(|_| format!("adb command timed out: adb {}", args.join(" ")))?
        .map_err(|e| format!("Failed to run adb ({}): {e}", adb.display()))
}

pub(crate) async fn run_adb_text(args: &[&str]) -> Result<String, String> {
    let (adb, ver) = resolve_adb().await;
    if ver.is_none() {
        return Err("adb executable was not found in PATH or Android SDK paths".into());
    }
    let out = run_adb_raw(&adb, args).await?;
    let stdout = String::from_utf8_lossy(&out.stdout).to_string();
    let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
    if !out.status.success() {
        return Err(if stderr.is_empty() {
            format!("adb {} exited with {}", args.join(" "), out.status)
        } else {
            stderr
        });
    }
    Ok(if stdout.trim().is_empty() { stderr } else { stdout })
}

pub fn parse_adb_devices(raw: &str) -> Vec<AdbDevice> {
    let mut devices = Vec::new();
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty()
            || trimmed.starts_with("List of devices")
            || trimmed.starts_with('*')
        {
            continue;
        }
        let mut parts = trimmed.split_whitespace();
        let Some(serial) = parts.next() else { continue };
        let Some(state) = parts.next() else { continue };

        let mut model: Option<String> = None;
        let mut product: Option<String> = None;
        for token in parts {
            if let Some(m) = token.strip_prefix("model:") {
                let clean = m.replace('_', " ").trim().to_string();
                if !clean.is_empty() {
                    model = Some(clean);
                }
            } else if let Some(p) = token.strip_prefix("product:") {
                let clean = p.trim().to_string();
                if !clean.is_empty() {
                    product = Some(clean);
                }
            }
        }

        let transport = if serial.contains(':') || serial.contains("._tcp") {
            "wifi".to_string()
        } else {
            "usb".to_string()
        };

        devices.push(AdbDevice {
            serial: serial.to_string(),
            state: state.to_string(),
            transport,
            model,
            product,
        });
    }
    devices
}

fn valid_lan_ipv4(raw: &str) -> Option<String> {
    let trimmed = raw.trim().strip_prefix("::ffff:").unwrap_or(raw.trim());
    let addr: Ipv4Addr = trimmed.parse().ok()?;
    if addr.is_loopback() || addr.is_unspecified() {
        return None;
    }
    Some(addr.to_string())
}

pub fn parse_ip_from_route(raw: &str) -> Option<String> {
    let mut fallback: Option<String> = None;
    for line in raw.lines() {
        let tokens: Vec<&str> = line.split_whitespace().collect();
        for pair in tokens.windows(2) {
            if pair[0] == "src" {
                if let Some(ip) = valid_lan_ipv4(pair[1]) {
                    if line.contains("wlan") {
                        return Some(ip);
                    }
                    if fallback.is_none() {
                        fallback = Some(ip);
                    }
                }
            }
        }
    }
    fallback
}

pub fn parse_ip_from_addr(raw: &str) -> Option<String> {
    for line in raw.lines() {
        let tokens: Vec<&str> = line.split_whitespace().collect();
        for pair in tokens.windows(2) {
            if pair[0] == "inet" {
                let ip_part = pair[1].split('/').next().unwrap_or(pair[1]);
                if let Some(ip) = valid_lan_ipv4(ip_part) {
                    return Some(ip);
                }
            }
        }
    }
    None
}

fn validate_package_name(pkg: &str) -> Result<String, String> {
    let trimmed = pkg.trim();
    if trimmed.is_empty() {
        return Err("Select an installed Android package to stream".into());
    }
    if !trimmed
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'_')
    {
        return Err(format!("Invalid Android package identifier: {trimmed}"));
    }
    Ok(trimmed.to_string())
}

pub fn build_scrcpy_args(config: &ScrcpyLaunchConfig) -> Result<Vec<String>, String> {
    let serial = config.serial.trim();
    if serial.is_empty() {
        return Err("Target ADB device serial is required".into());
    }

    let mut args = vec!["-s".to_string(), serial.to_string()];

    if let Some(size) = config.max_size {
        if size > 0 {
            args.push(format!("--max-size={size}"));
        }
    }

    let bitrate = config.video_bit_rate.trim();
    if !bitrate.is_empty() {
        args.push(format!("--video-bit-rate={bitrate}"));
    }

    if config.max_fps > 0 {
        args.push(format!("--max-fps={}", config.max_fps));
    }

    if config.turn_screen_off {
        args.push("--turn-screen-off".to_string());
    }
    if config.stay_awake {
        args.push("--stay-awake".to_string());
    }
    if config.always_on_top {
        args.push("--always-on-top".to_string());
    }
    if !config.forward_audio {
        args.push("--no-audio".to_string());
    }

    if config.keyboard_mode == "uhid" {
        args.push("--keyboard=uhid".to_string());
    }

    if config.mode == "app_stream" {
        let pkg = validate_package_name(config.app_package.as_deref().unwrap_or_default())?;
        args.push("--new-display=1080x2400".to_string());
        args.push(format!("--start-app={pkg}"));
    }

    let title = config
        .window_title
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Seam — Android");
    args.push(format!("--window-title={title}"));

    Ok(args)
}

fn classify_log_line(line: &str) -> &'static str {
    let lower = line.to_ascii_lowercase();
    if lower.contains("error:") || line.contains("ERROR:") {
        "error"
    } else if lower.contains("warn:") || line.contains("WARN:") {
        "warn"
    } else {
        "info"
    }
}

fn kill_pid_sync(pid: u32) {
    #[cfg(unix)]
    {
        let mut cmd = std::process::Command::new("kill");
        cmd.args(["-TERM", &pid.to_string()])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        configure_std_cmd(&mut cmd);
        let _ = cmd.status();
    }
    #[cfg(windows)]
    {
        let mut cmd = std::process::Command::new("taskkill");
        cmd.args(["/PID", &pid.to_string(), "/T", "/F"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        configure_std_cmd(&mut cmd);
        let _ = cmd.status();
    }
}

/// Immediately stops every active `scrcpy` child process managed by Seam.
pub fn kill_all(app: &AppHandle) {
    let st = state(app);
    let sessions = {
        let mut guard = st.mirror.sessions.lock();
        guard.drain().map(|(_, s)| s).collect::<Vec<_>>()
    };

    for mut session in sessions {
        if let Some(tx) = session.kill_tx.take() {
            let _ = tx.send(());
        }
        if let Some(pid) = session.pid {
            kill_pid_sync(pid);
        }
    }
}

#[tauri::command]
pub async fn check_mirror_tools() -> MirrorToolsStatus {
    let ((_, adb_version), (_, scrcpy_version)) = tokio::join!(resolve_adb(), resolve_scrcpy());
    MirrorToolsStatus {
        adb_available: adb_version.is_some(),
        adb_version,
        scrcpy_available: scrcpy_version.is_some(),
        scrcpy_version,
    }
}

#[tauri::command]
pub async fn list_adb_devices() -> Result<Vec<AdbDevice>, String> {
    let out = run_adb_text(&["devices", "-l"]).await?;
    Ok(parse_adb_devices(&out))
}

#[tauri::command]
pub async fn enable_wireless_adb(app: AppHandle, usb_serial: String) -> Result<String, String> {
    let serial = usb_serial.trim();
    if serial.is_empty() {
        return Err("Select a USB-connected Android device first".into());
    }

    // Resolve phone Wi-Fi IPv4 before restarting adbd in TCP mode.
    let mut detected_ip: Option<String> = {
        let snap = state(&app).snapshot();
        if snap.connected
            && snap.active_transport == Some(crate::protocol::ActiveTransport::Wifi)
        {
            snap.remote_addr.as_deref().and_then(valid_lan_ipv4)
        } else {
            None
        }
    };

    if detected_ip.is_none() {
        if let Ok(route_out) = run_adb_text(&["-s", serial, "shell", "ip", "route"]).await {
            detected_ip = parse_ip_from_route(&route_out);
        }
    }
    if detected_ip.is_none() {
        if let Ok(addr_out) =
            run_adb_text(&["-s", serial, "shell", "ip", "-f", "inet", "addr", "show", "wlan0"])
                .await
        {
            detected_ip = parse_ip_from_addr(&addr_out);
        }
    }

    let phone_ip = detected_ip.ok_or_else(|| {
        "Could not detect phone Wi-Fi IPv4 address. Ensure Wi-Fi is connected on the phone."
            .to_string()
    })?;

    emit_log(
        &app,
        "cmd",
        format!("$ adb -s {serial} tcpip 5555"),
    );
    let tcpip_out = run_adb_text(&["-s", serial, "tcpip", "5555"]).await?;
    for line in tcpip_out.lines().map(str::trim).filter(|l| !l.is_empty()) {
        emit_log(&app, "info", line);
    }

    // Give adbd a moment to switch from USB to TCP/IP listener.
    tokio::time::sleep(Duration::from_millis(1200)).await;

    let target = format!("{phone_ip}:5555");
    emit_log(&app, "cmd", format!("$ adb connect {target}"));
    let mut connect_out = run_adb_text(&["connect", &target]).await?;
    let mut lower = connect_out.to_ascii_lowercase();

    if lower.contains("cannot connect") || lower.contains("failed") || lower.contains("refused") {
        tokio::time::sleep(Duration::from_millis(900)).await;
        connect_out = run_adb_text(&["connect", &target]).await?;
        lower = connect_out.to_ascii_lowercase();
    }

    for line in connect_out.lines().map(str::trim).filter(|l| !l.is_empty()) {
        emit_log(
            &app,
            if lower.contains("cannot connect") || lower.contains("failed") {
                "error"
            } else {
                "info"
            },
            line,
        );
    }

    if lower.contains("cannot connect")
        || lower.contains("failed")
        || lower.contains("unable to connect")
    {
        return Err(connect_out.trim().to_string());
    }

    Ok(target)
}

#[tauri::command]
pub async fn connect_wireless_adb(app: AppHandle, address: String) -> Result<String, String> {
    let trimmed = address.trim();
    if trimmed.is_empty() {
        return Err("Enter a wireless ADB IP:Port address".into());
    }
    let normalized = if trimmed.contains(':') {
        trimmed.to_string()
    } else {
        format!("{trimmed}:5555")
    };

    emit_log(&app, "cmd", format!("$ adb connect {normalized}"));
    let out = run_adb_text(&["connect", &normalized]).await?;
    let lower = out.to_ascii_lowercase();
    for line in out.lines().map(str::trim).filter(|l| !l.is_empty()) {
        emit_log(
            &app,
            if lower.contains("cannot connect") || lower.contains("failed") || lower.contains("unable") {
                "error"
            } else {
                "info"
            },
            line,
        );
    }
    if lower.contains("cannot connect")
        || lower.contains("failed")
        || lower.contains("unable to connect")
    {
        return Err(out.trim().to_string());
    }
    Ok(normalized)
}

#[tauri::command]
pub async fn disconnect_wireless_adb(app: AppHandle, address: String) -> Result<String, String> {
    let trimmed = address.trim();
    if trimmed.is_empty() {
        return Err("ADB address is required".into());
    }
    emit_log(&app, "cmd", format!("$ adb disconnect {trimmed}"));
    let out = run_adb_text(&["disconnect", trimmed]).await?;
    for line in out.lines().map(str::trim).filter(|l| !l.is_empty()) {
        emit_log(&app, "info", line);
    }
    Ok(out.trim().to_string())
}

#[tauri::command]
pub async fn start_scrcpy(
    app: AppHandle,
    config: ScrcpyLaunchConfig,
) -> Result<ScrcpyStatus, String> {
    let ((adb_bin, _), (scrcpy_bin, scrcpy_ver)) =
        tokio::join!(resolve_adb(), resolve_scrcpy());
    if scrcpy_ver.is_none() {
        return Err("scrcpy was not found on PATH. Install scrcpy 3.x+ to mirror.".into());
    }

    let args = build_scrcpy_args(&config)?;

    // Ensure only one managed scrcpy session runs at a time so state & timers remain deterministic.
    let _ = stop_scrcpy(app.clone(), None).await;

    emit_log(&app, "cmd", format!("$ scrcpy {}", args.join(" ")));

    let mut cmd = Command::new(&scrcpy_bin);
    cmd.args(&args)
        .env("ADB", &adb_bin)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    configure_tokio_cmd(&mut cmd);

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to spawn scrcpy: {e}"))?;

    let pid = child.id();
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();

    let started_at = now_ms();
    let serial = config.serial.trim().to_string();
    let status = ScrcpyStatus {
        running: true,
        serial: Some(serial.clone()),
        mode: Some(config.mode.clone()),
        app_package: config.app_package.clone(),
        started_at: Some(started_at),
        exit_code: None,
        error: None,
    };

    let st = state(&app);
    let session_id = st.mirror.next_session_id.fetch_add(1, Ordering::Relaxed);
    let (kill_tx, mut kill_rx) = oneshot::channel::<()>();
    let (done_tx, done_rx) = watch::channel(false);

    st.mirror.sessions.lock().insert(
        serial.clone(),
        ManagedSession {
            session_id,
            pid,
            status: status.clone(),
            kill_tx: Some(kill_tx),
            done_rx,
        },
    );
    *st.mirror.last_status.lock() = status.clone();
    let _ = app.emit(events::SCRCPY_STATE_CHANGED, &status);

    let last_error_line: Arc<Mutex<Option<String>>> = Arc::new(Mutex::new(None));

    if let Some(out_pipe) = stdout {
        let app_clone = app.clone();
        let err_ref = last_error_line.clone();
        tauri::async_runtime::spawn(async move {
            let mut lines = BufReader::new(out_pipe).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let trimmed = line.trim();
                if trimmed.is_empty() {
                    continue;
                }
                let lvl = classify_log_line(trimmed);
                if lvl == "error" {
                    *err_ref.lock() = Some(trimmed.to_string());
                }
                emit_log(&app_clone, lvl, trimmed);
            }
        });
    }

    if let Some(err_pipe) = stderr {
        let app_clone = app.clone();
        let err_ref = last_error_line.clone();
        tauri::async_runtime::spawn(async move {
            let mut lines = BufReader::new(err_pipe).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let trimmed = line.trim();
                if trimmed.is_empty() {
                    continue;
                }
                let lvl = classify_log_line(trimmed);
                if lvl == "error" {
                    *err_ref.lock() = Some(trimmed.to_string());
                }
                emit_log(&app_clone, lvl, trimmed);
            }
        });
    }

    let app_wait = app.clone();
    let serial_wait = serial.clone();
    let mode_wait = config.mode.clone();
    let pkg_wait = config.app_package.clone();
    tauri::async_runtime::spawn(async move {
        let mut stopped_by_user = false;
        let exit_status = tokio::select! {
            res = child.wait() => res,
            _ = &mut kill_rx => {
                stopped_by_user = true;
                let _ = child.start_kill();
                child.wait().await
            }
        };

        let exit_code = exit_status.as_ref().ok().and_then(|s| s.code());
        let error = if stopped_by_user {
            None
        } else {
            match &exit_status {
                Ok(st) if st.success() => None,
                Ok(st) => Some(
                    last_error_line
                        .lock()
                        .clone()
                        .unwrap_or_else(|| format!("scrcpy exited with status {st}")),
                ),
                Err(e) => Some(format!("scrcpy process error: {e}")),
            }
        };

        if let Some(ref err) = error {
            emit_log(&app_wait, "error", err);
        } else {
            emit_log(
                &app_wait,
                "info",
                if stopped_by_user {
                    "Mirror session stopped".to_string()
                } else {
                    "Mirror session ended".to_string()
                },
            );
        }

        let final_status = ScrcpyStatus {
            running: false,
            serial: Some(serial_wait.clone()),
            mode: Some(mode_wait),
            app_package: pkg_wait,
            started_at: Some(started_at),
            exit_code,
            error,
        };

        let st = state(&app_wait);
        {
            let mut guard = st.mirror.sessions.lock();
            if guard
                .get(&serial_wait)
                .is_some_and(|s| s.session_id == session_id)
            {
                guard.remove(&serial_wait);
            }
        }
        *st.mirror.last_status.lock() = final_status.clone();
        let _ = app_wait.emit(events::SCRCPY_STATE_CHANGED, &final_status);
        let _ = done_tx.send(true);
    });

    Ok(status)
}

#[tauri::command]
pub async fn stop_scrcpy(
    app: AppHandle,
    serial: Option<String>,
) -> Result<ScrcpyStatus, String> {
    let st = state(&app);
    let targets: Vec<ManagedSession> = {
        let mut guard = st.mirror.sessions.lock();
        if let Some(ref key) = serial {
            guard.remove(key).into_iter().collect()
        } else {
            guard.drain().map(|(_, s)| s).collect()
        }
    };

    for mut session in targets {
        if let Some(tx) = session.kill_tx.take() {
            let _ = tx.send(());
        }
        let mut rx = session.done_rx;
        if !*rx.borrow() {
            let _ = tokio::time::timeout(Duration::from_millis(1500), rx.changed()).await;
        }
    }

    Ok(get_scrcpy_status(app))
}

#[tauri::command]
pub fn get_scrcpy_status(app: AppHandle) -> ScrcpyStatus {
    let st = state(&app);
    if let Some(active) = st.mirror.sessions.lock().values().next() {
        return active.status.clone();
    }
    let last = st.mirror.last_status.lock().clone();
    last
}

#[tauri::command]
pub async fn list_device_apps(serial: String) -> Result<Vec<String>, String> {
    let target = serial.trim();
    if target.is_empty() {
        return Err("Select an Android device first".into());
    }
    let out = run_adb_text(&["-s", target, "shell", "pm", "list", "packages", "-3"]).await?;
    let mut pkgs: Vec<String> = out
        .lines()
        .filter_map(|line| {
            let trimmed = line.trim().trim_end_matches('\r');
            trimmed
                .strip_prefix("package:")
                .map(str::trim)
                .filter(|p| !p.is_empty())
                .map(ToString::to_string)
        })
        .collect();
    pkgs.sort_by_key(|p| p.to_ascii_lowercase());
    pkgs.dedup();
    Ok(pkgs)
}

#[tauri::command]
pub async fn send_adb_keyevent(serial: String, action: String) -> Result<(), String> {
    let target = serial.trim();
    if target.is_empty() {
        return Err("Select an Android device first".into());
    }
    let code = match action.as_str() {
        "back" => "4",
        "home" => "3",
        "recents" => "187",
        "vol_up" => "24",
        "vol_down" => "25",
        "mute" => "164",
        "power" => "26",
        other => return Err(format!("Unsupported ADB key action: {other}")),
    };
    let _ = run_adb_text(&["-s", target, "shell", "input", "keyevent", code]).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_usb_and_wifi_adb_devices() {
        let sample = "\
List of devices attached
* daemon not running; starting now at tcp:5037
* daemon started successfully
38211FDJG0028N         device usb:1-2 product:husky model:Pixel_8_Pro device:husky transport_id:1
192.168.1.55:5555      device product:kalama model:Galaxy_S23_Ultra device:dm3q transport_id:2
R5CR1234567            unauthorized usb:1-3 transport_id:3
192.168.1.90:5555      offline transport_id:4
";
        let list = parse_adb_devices(sample);
        assert_eq!(list.len(), 4);

        assert_eq!(list[0].serial, "38211FDJG0028N");
        assert_eq!(list[0].state, "device");
        assert_eq!(list[0].transport, "usb");
        assert_eq!(list[0].model.as_deref(), Some("Pixel 8 Pro"));
        assert_eq!(list[0].product.as_deref(), Some("husky"));

        assert_eq!(list[1].serial, "192.168.1.55:5555");
        assert_eq!(list[1].transport, "wifi");
        assert_eq!(list[1].model.as_deref(), Some("Galaxy S23 Ultra"));

        assert_eq!(list[2].state, "unauthorized");
        assert_eq!(list[2].transport, "usb");

        assert_eq!(list[3].state, "offline");
        assert_eq!(list[3].transport, "wifi");
    }

    #[test]
    fn parses_wifi_ip_from_route_and_addr() {
        let route = "\
10.0.0.0/24 dev tun0 proto kernel scope link src 10.0.0.2
192.168.1.0/24 dev wlan0 proto kernel scope link src 192.168.1.42
";
        assert_eq!(parse_ip_from_route(route).as_deref(), Some("192.168.1.42"));

        let addr = "\
24: wlan0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500
    inet 192.168.1.42/24 brd 192.168.1.255 scope global wlan0
";
        assert_eq!(parse_ip_from_addr(addr).as_deref(), Some("192.168.1.42"));
    }

    #[test]
    fn builds_mirror_and_app_stream_args() {
        let cfg = ScrcpyLaunchConfig {
            serial: "192.168.1.42:5555".into(),
            max_size: Some(1920),
            video_bit_rate: "8M".into(),
            max_fps: 60,
            turn_screen_off: true,
            stay_awake: true,
            always_on_top: false,
            forward_audio: false,
            keyboard_mode: "uhid".into(),
            mode: "app_stream".into(),
            app_package: Some("com.whatsapp".into()),
            window_title: Some("Seam — Pixel 8".into()),
        };

        let args = build_scrcpy_args(&cfg).unwrap();
        assert_eq!(
            args,
            vec![
                "-s",
                "192.168.1.42:5555",
                "--max-size=1920",
                "--video-bit-rate=8M",
                "--max-fps=60",
                "--turn-screen-off",
                "--stay-awake",
                "--no-audio",
                "--keyboard=uhid",
                "--new-display=1080x2400",
                "--start-app=com.whatsapp",
                "--window-title=Seam — Pixel 8",
            ]
        );
    }
}
