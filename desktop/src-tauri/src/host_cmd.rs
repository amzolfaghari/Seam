//! Shared helpers for locating and spawning host OS binaries cleanly.
//!
//! When Seam runs inside a Linux `.AppImage`, `AppRun` injects `LD_LIBRARY_PATH`,
//! `APPDIR`, `GTK_PATH`, `QT_PLUGIN_PATH`, etc., which break host binaries like
//! `scrcpy`, `adb`, `xdg-open`, `gdbus`, `pw-play`, and `paplay`. Stripping those
//! overrides before probing or spawning ensures host tools link against system
//! libraries cleanly.

use std::path::{Path, PathBuf};

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[cfg(target_os = "linux")]
const APPIMAGE_ENV_VARS: &[&str] = &[
    "LD_LIBRARY_PATH",
    "LD_PRELOAD",
    "APPDIR",
    "APPIMAGE",
    "ARGV0",
    "OWD",
    "GTK_PATH",
    "GTK_EXE_PREFIX",
    "GTK_DATA_PREFIX",
    "GDK_PIXBUF_MODULE_FILE",
    "GDK_PIXBUF_MODULEDIR",
    "GIO_EXTRA_MODULES",
    "QT_PLUGIN_PATH",
    "QT_QPA_PLATFORM_PLUGIN_PATH",
    "QML2_IMPORT_PATH",
    "GCONV_PATH",
    "PYTHONHOME",
    "PYTHONPATH",
];

/// Returns `true` when running inside a Linux AppImage bundle.
#[cfg(target_os = "linux")]
pub fn is_appimage() -> bool {
    std::env::var_os("APPIMAGE").is_some() || std::env::var_os("APPDIR").is_some()
}

/// Strips AppImage-injected environment overrides from a `std::process::Command`
/// (and applies `CREATE_NO_WINDOW` on Windows).
pub fn sanitize_std_cmd(cmd: &mut std::process::Command) {
    #[cfg(target_os = "linux")]
    if is_appimage() {
        for var in APPIMAGE_ENV_VARS {
            cmd.env_remove(var);
        }
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    let _ = cmd;
}

/// Strips AppImage-injected environment overrides from a `tokio::process::Command`
/// (and applies `CREATE_NO_WINDOW` on Windows).
pub fn sanitize_tokio_cmd(cmd: &mut tokio::process::Command) {
    #[cfg(target_os = "linux")]
    if is_appimage() {
        for var in APPIMAGE_ENV_VARS {
            cmd.env_remove(var);
        }
    }
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    let _ = cmd;
}

fn is_executable_file(path: &Path) -> bool {
    if !path.is_file() {
        return false;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if let Ok(meta) = path.metadata() {
            return (meta.permissions().mode() & 0o111) != 0;
        }
    }
    true
}

/// Resolves an external host binary by searching `$PATH`, standard system
/// directories (`/usr/bin`, `/usr/local/bin`, `~/.local/bin`, `/snap/bin`),
/// and any caller-supplied `extra_candidates`.
pub fn find_host_binary(name: &str, extra_candidates: &[PathBuf]) -> Option<PathBuf> {
    let mut candidates = Vec::new();

    if let Some(path_var) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path_var) {
            if !dir.as_os_str().is_empty() {
                candidates.push(dir.join(name));
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        candidates.push(PathBuf::from("/usr/bin").join(name));
        candidates.push(PathBuf::from("/usr/local/bin").join(name));
        candidates.push(PathBuf::from("/bin").join(name));
        candidates.push(PathBuf::from("/snap/bin").join(name));
        if let Some(home) = std::env::var_os("HOME") {
            candidates.push(PathBuf::from(home).join(".local/bin").join(name));
        }
    }

    candidates.extend(extra_candidates.iter().cloned());

    let mut seen = std::collections::HashSet::new();
    for cand in candidates {
        if !seen.insert(cand.clone()) {
            continue;
        }
        if is_executable_file(&cand) {
            return Some(cand);
        }
    }
    None
}
