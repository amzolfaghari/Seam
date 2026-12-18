//! Persistent settings & identity (token, desktop id) stored as JSON in the
//! platform config dir (e.g. `~/.config/app.seam.desktop`).

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

pub const DEFAULT_PORT: u16 = 51820;
pub const DEFAULT_TOAST_DURATION_SECS: u16 = 5;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum NotificationStyle {
    /// Custom frameless Seam floating popup with inline Direct Reply & Copy OTP.
    #[default]
    Custom,
    /// Native OS desktop notification daemon.
    Native,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum PhoneClipboardMode {
    /// Prompt via floating toast with Copy / Dismiss buttons (do not overwrite PC clipboard).
    #[default]
    Ask,
    /// Automatically write incoming phone clipboard payloads to the PC clipboard.
    Auto,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum ThemeMode {
    #[default]
    Dark,
    Light,
    System,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum AppLanguage {
    #[default]
    En,
    Fa,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum ConnectionMode {
    #[default]
    Auto,
    Wifi,
    Usb,
    Bluetooth,
}

impl ConnectionMode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Auto => "auto",
            Self::Wifi => "wifi",
            Self::Usb => "usb",
            Self::Bluetooth => "bluetooth",
        }
    }

    pub fn parse(raw: &str) -> Result<Self, String> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "auto" => Ok(Self::Auto),
            "wifi" => Ok(Self::Wifi),
            "usb" => Ok(Self::Usb),
            "bluetooth" => Ok(Self::Bluetooth),
            other => Err(format!("Unsupported connection mode: {other}")),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub device_name: String,
    pub port: u16,
    pub auto_otp: bool,
    pub clipboard_sync: bool,
    #[serde(default)]
    pub phone_clipboard_mode: PhoneClipboardMode,
    pub native_notifications: bool,
    pub notification_style: NotificationStyle,
    #[serde(default = "default_toast_duration_secs")]
    pub toast_duration_secs: u16,
    pub minimize_to_tray: bool,
    #[serde(default)]
    pub connection_mode: ConnectionMode,
    #[serde(default = "default_true")]
    pub usb_auto_bridge: bool,
    #[serde(default)]
    pub download_dir: Option<String>,
    #[serde(default)]
    pub theme: ThemeMode,
    #[serde(default)]
    pub language: AppLanguage,
}

fn default_true() -> bool {
    true
}

fn default_toast_duration_secs() -> u16 {
    DEFAULT_TOAST_DURATION_SECS
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            device_name: default_device_name(),
            port: DEFAULT_PORT,
            auto_otp: true,
            clipboard_sync: true,
            phone_clipboard_mode: PhoneClipboardMode::Ask,
            native_notifications: true,
            notification_style: NotificationStyle::Custom,
            toast_duration_secs: DEFAULT_TOAST_DURATION_SECS,
            minimize_to_tray: true,
            connection_mode: ConnectionMode::Auto,
            usb_auto_bridge: true,
            download_dir: None,
            theme: ThemeMode::Dark,
            language: AppLanguage::En,
        }
    }
}

impl Settings {
    /// Clamp / sanitize user supplied values.
    pub fn sanitized(mut self) -> Self {
        self.device_name = self.device_name.trim().chars().take(48).collect();
        if self.device_name.is_empty() {
            self.device_name = default_device_name();
        }
        if self.port < 1024 {
            self.port = DEFAULT_PORT;
        }
        self.toast_duration_secs = self.toast_duration_secs.clamp(2, 30);
        self.download_dir = self
            .download_dir
            .map(|p| p.trim().to_string())
            .filter(|p| !p.is_empty());
        self
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Identity {
    pub desktop_id: String,
    pub token: String,
}

impl Identity {
    pub fn generate() -> Self {
        Self {
            desktop_id: uuid::Uuid::new_v4().to_string(),
            token: generate_token(),
        }
    }
}

/// 32 char `[A-Za-z0-9]` token from the OS CSPRNG (rejection sampling, no bias).
pub fn generate_token() -> String {
    const ALPHABET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let mut out = String::with_capacity(32);
    while out.len() < 32 {
        // uuid v4 is backed by `getrandom` (OS CSPRNG).
        for b in uuid::Uuid::new_v4().into_bytes() {
            // 248 = 62 * 4 → uniform after rejection.
            if b < 248 && out.len() < 32 {
                out.push(ALPHABET[(b % 62) as usize] as char);
            }
        }
    }
    out
}

pub fn default_device_name() -> String {
    hostname::get()
        .ok()
        .and_then(|h| h.into_string().ok())
        .map(|h| h.trim().to_string())
        .filter(|h| !h.is_empty())
        .unwrap_or_else(|| "Seam Desktop".to_string())
}

pub struct Store {
    dir: PathBuf,
}

impl Store {
    pub fn new(dir: PathBuf) -> Self {
        if let Err(e) = std::fs::create_dir_all(&dir) {
            log::warn!("cannot create config dir {}: {e}", dir.display());
        }
        Self { dir }
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    fn settings_path(&self) -> PathBuf {
        self.dir.join("settings.json")
    }

    fn identity_path(&self) -> PathBuf {
        self.dir.join("identity.json")
    }

    pub fn load_settings(&self) -> Settings {
        read_json::<Settings>(&self.settings_path())
            .map(Settings::sanitized)
            .unwrap_or_default()
    }

    pub fn save_settings(&self, s: &Settings) -> Result<(), String> {
        write_json(&self.settings_path(), s)
    }

    pub fn load_or_create_identity(&self) -> Identity {
        if let Some(id) = read_json::<Identity>(&self.identity_path()) {
            if id.token.len() >= 16 && !id.desktop_id.is_empty() {
                return id;
            }
        }
        let id = Identity::generate();
        if let Err(e) = self.save_identity(&id) {
            log::error!("failed to persist identity: {e}");
        }
        id
    }

    pub fn save_identity(&self, id: &Identity) -> Result<(), String> {
        write_json(&self.identity_path(), id)?;
        restrict_permissions(&self.identity_path());
        Ok(())
    }
}

fn read_json<T: for<'de> Deserialize<'de>>(path: &Path) -> Option<T> {
    let raw = std::fs::read_to_string(path).ok()?;
    match serde_json::from_str(&raw) {
        Ok(v) => Some(v),
        Err(e) => {
            log::warn!("ignoring corrupt {}: {e}", path.display());
            None
        }
    }
}

fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    let json = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    // Write atomically via a temp file.
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, json).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| e.to_string())
}

#[cfg(unix)]
fn restrict_permissions(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
}

#[cfg(not(unix))]
fn restrict_permissions(_path: &Path) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_shape() {
        let t = generate_token();
        assert_eq!(t.len(), 32);
        assert!(t.chars().all(|c| c.is_ascii_alphanumeric()));
        assert_ne!(t, generate_token());
    }

    #[test]
    fn legacy_settings_default_to_custom_popup() {
        let raw = r#"{"deviceName":"Test","port":51820,"autoOtp":true,"clipboardSync":true,"nativeNotifications":true,"minimizeToTray":true,"showSimulator":false}"#;
        let parsed: Settings = serde_json::from_str(raw).expect("valid legacy settings");
        assert_eq!(parsed.notification_style, NotificationStyle::Custom);
        assert_eq!(parsed.phone_clipboard_mode, PhoneClipboardMode::Ask);
        assert_eq!(parsed.connection_mode, ConnectionMode::Auto);
        assert!(parsed.usb_auto_bridge);
        assert!(parsed.native_notifications);
        assert_eq!(parsed.theme, ThemeMode::Dark);
        assert_eq!(parsed.language, AppLanguage::En);
    }
}
