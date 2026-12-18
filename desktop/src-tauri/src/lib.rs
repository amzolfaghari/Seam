//! Seam desktop backend.

mod audio;
mod bluetooth;
mod clipboard;
mod commands;
mod events;
mod files;
#[cfg(target_os = "linux")]
mod gtk_layer_shell;
mod handlers;
mod host_cmd;
mod mdns;
mod network;
mod otp;
mod protocol;
mod scrcpy;
mod server;
mod settings;
mod state;
mod toast;
mod tray;
mod usb_bridge;

use tauri::{Manager, WindowEvent};

const EMBEDDED_ICON_256: &[u8] = include_bytes!("../icons/128x128@2x.png");

pub fn run() {
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("info")).init();

    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let dir = app.path().app_config_dir()?;
            let _ = std::fs::create_dir_all(&dir);

            // Persist a copy of the 256x256 Seam icon so native OS notifications
            // always resolve a crisp icon path even during `tauri dev`.
            let icon_file = dir.join("seam-icon.png");
            let icon_path = match std::fs::write(&icon_file, EMBEDDED_ICON_256) {
                Ok(()) => Some(icon_file),
                Err(e) => {
                    log::warn!("failed to cache notification icon: {e}");
                    None
                }
            };

            let store = settings::Store::new(dir);
            let settings = store.load_settings();
            let identity = store.load_or_create_identity();
            app.manage(state::AppState::new(store, settings, identity, icon_path));

            // Explicitly attach the generated Seam icon to the main window.
            if let (Some(win), Some(icon)) =
                (app.get_webview_window("main"), tray::app_icon())
            {
                let _ = win.set_icon(icon);
            }

            toast::init(app)?;
            let initial_theme = state::state(app.handle()).settings().theme;
            toast::apply_window_theme(app.handle(), initial_theme);

            let handle = app.handle().clone();
            let clip = clipboard::spawn(handle.clone());
            let _ = state::state(&handle).clipboard.set(clip);

            tray::create(app)?;
            server::restart(&handle);
            mdns::refresh(&handle);
            usb_bridge::spawn_watcher(handle.clone());
            bluetooth::reconcile(&handle);
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                // Never destroy the reusable floating toast window or exit the app from it.
                if window.label() == toast::TOAST_WINDOW_LABEL {
                    api.prevent_close();
                    let _ = window.hide();
                    return;
                }
                let app = window.app_handle();
                if state::state(app).settings().minimize_to_tray {
                    api.prevent_close();
                    let _ = window.hide();
                } else {
                    usb_bridge::cleanup_all_sync(app);
                    scrcpy::kill_all(app);
                    app.exit(0);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_pairing_info,
            commands::regenerate_token,
            commands::get_settings,
            commands::update_settings,
            commands::get_connection_state,
            commands::get_server_status,
            commands::restart_server,
            commands::send_reply,
            commands::dismiss_notification,
            commands::get_toast_queue,
            commands::dismiss_toast_only,
            commands::sync_toast_window,
            commands::hide_toast_window,
            commands::focus_main_window,
            commands::close_main_window,
            commands::push_clipboard,
            commands::disconnect_device,
            commands::copy_to_clipboard,
            commands::send_call_action,
            commands::request_call_log,
            commands::request_contacts,
            commands::get_active_call,
            commands::request_sms_threads,
            commands::request_sms_messages,
            commands::send_sms,
            commands::sync_sound_prefs,
            commands::play_sound_cue,
            usb_bridge::get_usb_bridge_status,
            usb_bridge::set_usb_auto_bridge,
            usb_bridge::setup_usb_reverse,
            usb_bridge::remove_usb_reverse,
            bluetooth::get_bluetooth_status,
            bluetooth::refresh_bluetooth_devices,
            bluetooth::get_connection_mode,
            bluetooth::set_connection_mode,
            files::send_files_to_phone,
            files::cancel_file_transfer,
            files::get_file_transfers,
            files::clear_file_transfer_history,
            files::get_download_dir,
            files::set_download_dir,
            files::open_file_path,
            files::reveal_file_in_folder,
            files::pick_files_to_send,
            files::pick_download_folder,
            scrcpy::check_mirror_tools,
            scrcpy::list_adb_devices,
            scrcpy::enable_wireless_adb,
            scrcpy::connect_wireless_adb,
            scrcpy::disconnect_wireless_adb,
            scrcpy::start_scrcpy,
            scrcpy::stop_scrcpy,
            scrcpy::get_scrcpy_status,
            scrcpy::list_device_apps,
            scrcpy::send_adb_keyevent,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Seam")
        .run(|app_handle, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                usb_bridge::cleanup_all_sync(app_handle);
                scrcpy::kill_all(app_handle);
            }
        });
}
