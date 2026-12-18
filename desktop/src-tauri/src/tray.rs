//! System tray icon & menu.

use crate::settings::AppLanguage;
use crate::state::state;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Manager};

pub const TRAY_ID: &str = "seam-tray";
const EMBEDDED_ICON_PNG: &[u8] = include_bytes!("../icons/128x128.png");

pub fn app_icon() -> Option<Image<'static>> {
    Image::from_bytes(EMBEDDED_ICON_PNG).ok()
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn build_menu(app: &AppHandle, lang: AppLanguage) -> tauri::Result<Menu<tauri::Wry>> {
    let (show_label, quit_label) = match lang {
        AppLanguage::Fa => ("نمایش Seam", "خروج"),
        AppLanguage::En => ("Show Seam", "Quit"),
    };
    let show = MenuItem::with_id(app, "show", show_label, true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", quit_label, true, None::<&str>)?;
    Menu::with_items(app, &[&show, &separator, &quit])
}

pub fn refresh_locale(app: &AppHandle, lang: AppLanguage) {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        if let Ok(menu) = build_menu(app, lang) {
            let _ = tray.set_menu(Some(menu));
        }
    }
    state(app).emit_connection(app);
}

pub fn create(app: &App) -> tauri::Result<()> {
    let lang = state(app.handle()).settings().language;
    let menu = build_menu(app.handle(), lang)?;
    let initial_tip = match lang {
        AppLanguage::Fa => "Seam — دستگاهی متصل نیست",
        AppLanguage::En => "Seam — No device connected",
    };

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(initial_tip)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_main_window(app),
            "quit" => {
                crate::usb_bridge::cleanup_all_sync(app);
                crate::scrcpy::kill_all(app);
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app_icon().or_else(|| app.default_window_icon().cloned()) {
        builder = builder.icon(icon);
    }
    builder.build(app)?;
    Ok(())
}
