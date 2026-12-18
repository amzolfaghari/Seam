// Prevents an additional console window on Windows in release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(target_os = "linux")]
fn should_disable_webkit_dmabuf() -> bool {
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_some() {
        return false;
    }

    let is_wayland = std::env::var_os("WAYLAND_DISPLAY")
        .is_some_and(|v| !v.is_empty())
        || std::env::var("XDG_SESSION_TYPE")
            .map(|v| v.eq_ignore_ascii_case("wayland"))
            .unwrap_or(false);

    if !is_wayland {
        return false;
    }

    let has_nvidia = std::path::Path::new("/proc/driver/nvidia/version").exists()
        || std::path::Path::new("/sys/module/nvidia").exists();

    has_nvidia
}

fn main() {
    // WebKit2GTK's DMA-BUF renderer causes blank/black windows on Wayland + NVIDIA.
    // Opt out automatically before GTK/WebKit initializes unless the user set it explicitly.
    #[cfg(target_os = "linux")]
    if should_disable_webkit_dmabuf() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }

    seam_lib::run()
}
