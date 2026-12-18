//! Custom floating notification popup window (`toast-overlay`) manager.
//!
//! - Created programmatically before realization as an opaque frameless `#0E0E12`
//!   window titled `"Seam Toast"`.
//! - On Linux Wayland (`gtk_layer_shell::is_supported()`), attaches as a Wayland
//!   Layer Shell `Overlay` surface anchored to **Top + Right** (`16px` margins)
//!   with `KeyboardMode::OnDemand` so inline replies accept typing cleanly.
//! - On Windows / X11 (or compositors without layer-shell), positions at the
//!   **Top-Right** corner of the primary monitor work area (`16px` margins),
//!   respecting HiDPI scale factor.

use crate::events::{self, NotificationEvent};
use crate::settings::ThemeMode;
use crate::state::state;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::window::Color;
use tauri::{
    App, AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, WebviewUrl,
    WebviewWindowBuilder,
};

pub const TOAST_WINDOW_LABEL: &str = "toast-overlay";
pub const TOAST_WINDOW_TITLE: &str = "Seam Toast";
pub const TOAST_WIDTH: f64 = 388.0;
pub const TOAST_DEFAULT_HEIGHT: f64 = 158.0;
const MAX_TOAST_QUEUE: usize = 5;
const MARGIN_LOGICAL: f64 = 16.0;

static LAYER_SHELL_ACTIVE: AtomicBool = AtomicBool::new(false);

fn is_layer_shell_active() -> bool {
    LAYER_SHELL_ACTIVE.load(Ordering::Relaxed)
}

/// Programmatically build `toast-overlay` before GTK realization so
/// `gtk-layer-shell` can initialize cleanly on Wayland.
pub fn init(app: &App) -> tauri::Result<()> {
    let win = WebviewWindowBuilder::new(
        app,
        TOAST_WINDOW_LABEL,
        WebviewUrl::App("index.html#/toast".into()),
    )
    .title(TOAST_WINDOW_TITLE)
    .inner_size(TOAST_WIDTH, TOAST_DEFAULT_HEIGHT)
    .resizable(false)
    .maximizable(false)
    .minimizable(false)
    .decorations(false)
    .transparent(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .visible(false)
    .focused(false)
    .shadow(false)
    .background_color(Color(0x0E, 0x0E, 0x12, 0xFF))
    .build()?;

    #[cfg(target_os = "linux")]
    configure_linux_window(&win);

    #[cfg(not(target_os = "linux"))]
    let _ = win;

    Ok(())
}

#[cfg(target_os = "linux")]
fn configure_linux_window(win: &tauri::WebviewWindow) {
    use gtk::prelude::*;

    let Ok(gtk_win) = win.gtk_window() else {
        return;
    };

    // Strip any GTK3 CSD shadow/margin/border so the WebView fills 100% edge-to-edge
    // without a translucent halo or clipped left edge.
    gtk_win.set_widget_name("seam-toast-window");
    let css = gtk::CssProvider::new();
    let _ = css.load_from_data(
        b"#seam-toast-window,
          #seam-toast-window.background,
          #seam-toast-window.csd,
          #seam-toast-window.solid-csd,
          #seam-toast-window decoration,
          #seam-toast-window .titlebar {
            margin: 0px;
            padding: 0px;
            min-height: 0px;
            border: none;
            border-radius: 0px;
            box-shadow: none;
            background-color: #0E0E12;
          }",
    );
    if let Some(screen) = WidgetExt::screen(&gtk_win) {
        gtk::StyleContext::add_provider_for_screen(
            &screen,
            &css,
            gtk::STYLE_PROVIDER_PRIORITY_USER,
        );
    }

    // Attach Wayland Layer Shell BEFORE the GTK window is realized.
    if !gtk_win.is_realized() {
        if crate::gtk_layer_shell::is_supported() {
            crate::gtk_layer_shell::init_for_window(&gtk_win);
            crate::gtk_layer_shell::set_namespace(&gtk_win, "seam-toast");
            crate::gtk_layer_shell::set_layer(&gtk_win, crate::gtk_layer_shell::Layer::Overlay);

            if let Some(display) = gtk::gdk::Display::default() {
                let primary = display.primary_monitor().or_else(|| display.monitor(0));
                crate::gtk_layer_shell::set_monitor(&gtk_win, primary.as_ref());
            }

            crate::gtk_layer_shell::set_anchor(&gtk_win, crate::gtk_layer_shell::Edge::Top, true);
            crate::gtk_layer_shell::set_anchor(
                &gtk_win,
                crate::gtk_layer_shell::Edge::Right,
                true,
            );
            crate::gtk_layer_shell::set_anchor(
                &gtk_win,
                crate::gtk_layer_shell::Edge::Left,
                false,
            );
            crate::gtk_layer_shell::set_anchor(
                &gtk_win,
                crate::gtk_layer_shell::Edge::Bottom,
                false,
            );
            crate::gtk_layer_shell::set_margin(
                &gtk_win,
                crate::gtk_layer_shell::Edge::Top,
                MARGIN_LOGICAL as i32,
            );
            crate::gtk_layer_shell::set_margin(
                &gtk_win,
                crate::gtk_layer_shell::Edge::Right,
                MARGIN_LOGICAL as i32,
            );
            crate::gtk_layer_shell::set_exclusive_zone(&gtk_win, 0);
            crate::gtk_layer_shell::set_keyboard_mode(
                &gtk_win,
                crate::gtk_layer_shell::KeyboardMode::OnDemand,
            );

            LAYER_SHELL_ACTIVE.store(true, Ordering::Relaxed);
            log::info!(
                "toast-overlay initialized via Wayland gtk-layer-shell (Top-Right, Overlay)"
            );
        } else {
            LAYER_SHELL_ACTIVE.store(false, Ordering::Relaxed);
            log::info!(
                "gtk-layer-shell not supported on display; using Top-Right screen coordinates"
            );
        }
    } else {
        log::warn!("toast-overlay GTK window was already realized before layer-shell init");
    }
}

/// Enqueue or update a toast notification and surface the floating window.
pub fn push(app: &AppHandle, item: NotificationEvent) {
    let snapshot = {
        let st = state(app);
        let mut queue = st.toasts.lock();
        queue.retain(|x| x.notification.key != item.notification.key);
        queue.insert(0, item);
        queue.truncate(MAX_TOAST_QUEUE);
        queue.clone()
    };

    let _ = app.emit(events::TOAST_QUEUE_UPDATED, &snapshot);
    sync_window(app, TOAST_DEFAULT_HEIGHT, false);
}

/// Remove a notification from the active toast queue (e.g. dismissed or removed on phone).
pub fn remove(app: &AppHandle, key: &str) -> Vec<NotificationEvent> {
    let snapshot = {
        let st = state(app);
        let mut queue = st.toasts.lock();
        queue.retain(|x| x.notification.key != key);
        queue.clone()
    };
    let _ = app.emit(events::TOAST_QUEUE_UPDATED, &snapshot);
    snapshot
}

/// Drop a key from the stored queue without forcing an immediate re-render
/// (used right after `send_reply` so the UI can show its brief "Sent" state first).
pub fn silent_remove(app: &AppHandle, key: &str) {
    let st = state(app);
    st.toasts.lock().retain(|x| x.notification.key != key);
}

pub fn hide_if_idle(app: &AppHandle) {
    let st = state(app);
    let empty_toasts = st.toasts.lock().is_empty();
    let no_call = st.active_call.lock().is_none();
    if empty_toasts && no_call {
        hide_window(app);
    }
}

/// Resize, anchor to Top-Right, show, and optionally focus `toast-overlay`.
pub fn sync_window(app: &AppHandle, height_logical: f64, focus: bool) {
    let Some(win) = app.get_webview_window(TOAST_WINDOW_LABEL) else {
        return;
    };

    let clamped_h = height_logical.clamp(112.0, 560.0);
    let _ = win.set_size(LogicalSize::new(TOAST_WIDTH, clamped_h));
    let _ = win.set_always_on_top(true);
    let _ = win.set_skip_taskbar(true);

    // On GTK3 (especially `resizable: false` + `gtk-layer-shell`), update `size_request`
    // on the main thread so height expansions/collapses apply immediately.
    #[cfg(target_os = "linux")]
    {
        let app_clone = app.clone();
        let target_w = TOAST_WIDTH.round() as i32;
        let target_h = clamped_h.round() as i32;
        let _ = app.run_on_main_thread(move || {
            use gtk::prelude::*;
            if let Some(w) = app_clone.get_webview_window(TOAST_WINDOW_LABEL) {
                if let Ok(vbox) = w.default_vbox() {
                    vbox.set_size_request(target_w, target_h);
                }
                if let Ok(gtk_win) = w.gtk_window() {
                    gtk_win.set_size_request(target_w, target_h);
                    // Per gtk-layer-shell docs: resize(1, 1) forces GTK3 to shrink down
                    // to the new size_request when collapsing as well as expanding.
                    if is_layer_shell_active() {
                        gtk_win.resize(1, 1);
                    } else {
                        gtk_win.resize(target_w, target_h);
                    }
                }
            }
        });
    }

    // On Windows / X11 / non-layer-shell compositors, position at Top-Right of primary monitor.
    if !is_layer_shell_active() {
        let monitor = app
            .primary_monitor()
            .ok()
            .flatten()
            .or_else(|| win.current_monitor().ok().flatten());

        if let Some(m) = monitor {
            let scale = m.scale_factor().max(1.0);
            let work = m.work_area();
            let (area_x, area_y, area_w) = if work.size.width > 0 && work.size.height > 0 {
                (work.position.x, work.position.y, work.size.width as i32)
            } else {
                let pos = m.position();
                let sz = m.size();
                (pos.x, pos.y, sz.width as i32)
            };

            let w_phys = (TOAST_WIDTH * scale).round() as i32;
            let margin_phys = (MARGIN_LOGICAL * scale).round() as i32;

            let x = (area_x + area_w - w_phys - margin_phys).max(area_x);
            let y = area_y + margin_phys;
            let _ = win.set_position(PhysicalPosition::new(x, y));
        }
    }

    if !win.is_visible().unwrap_or(false) {
        let _ = win.show();
    }
    if focus {
        let _ = win.set_focusable(true);
        let _ = win.set_focus();
    }
}

pub fn hide_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window(TOAST_WINDOW_LABEL) {
        let _ = win.hide();
    }
}

/// Synchronize native window background colors so resize edges never flash the wrong theme.
pub fn apply_window_theme(app: &AppHandle, theme: ThemeMode) {
    let is_light = matches!(theme, ThemeMode::Light);
    let main_color = if is_light {
        Color(0xF8, 0xFA, 0xFC, 0xFF)
    } else {
        Color(0x09, 0x09, 0x0B, 0xFF)
    };
    let toast_color = if is_light {
        Color(0xFF, 0xFF, 0xFF, 0xFF)
    } else {
        Color(0x0E, 0x0E, 0x12, 0xFF)
    };

    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.set_background_color(Some(main_color));
    }
    if let Some(toast_win) = app.get_webview_window(TOAST_WINDOW_LABEL) {
        let _ = toast_win.set_background_color(Some(toast_color));
    }

    #[cfg(target_os = "linux")]
    {
        let bg_hex = if is_light { "#FFFFFF" } else { "#0E0E12" };
        let app_clone = app.clone();
        let _ = app.run_on_main_thread(move || {
            use gtk::prelude::*;
            if let Some(toast_win) = app_clone.get_webview_window(TOAST_WINDOW_LABEL) {
                if let Ok(gtk_win) = toast_win.gtk_window() {
                    let css = gtk::CssProvider::new();
                    let snippet = format!(
                        "#seam-toast-window, #seam-toast-window.background {{ background-color: {bg_hex}; }}"
                    );
                    let _ = css.load_from_data(snippet.as_bytes());
                    if let Some(screen) = WidgetExt::screen(&gtk_win) {
                        gtk::StyleContext::add_provider_for_screen(
                            &screen,
                            &css,
                            gtk::STYLE_PROVIDER_PRIORITY_USER,
                        );
                    }
                }
            }
        });
    }
}
