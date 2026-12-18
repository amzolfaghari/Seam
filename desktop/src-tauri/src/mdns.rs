//! mDNS / DNS-SD advertisement (`_seam._tcp.local.`).

use crate::protocol::{os_name, MDNS_SERVICE_TYPE, PROTOCOL_VERSION};
use crate::settings::ConnectionMode;
use crate::state::state;
use mdns_sd::{ServiceDaemon, ServiceInfo};
use std::collections::HashMap;
use tauri::AppHandle;

pub struct MdnsHandle {
    daemon: ServiceDaemon,
    fullname: String,
}

impl Drop for MdnsHandle {
    fn drop(&mut self) {
        let _ = self.daemon.unregister(&self.fullname);
        let _ = self.daemon.shutdown();
    }
}

/// mDNS host labels must be simple: keep `[a-z0-9-]`.
fn host_label(name: &str) -> String {
    let label: String = name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c.to_ascii_lowercase() } else { '-' })
        .collect::<String>()
        .trim_matches('-')
        .chars()
        .take(40)
        .collect();
    if label.is_empty() {
        "seam-desktop".into()
    } else {
        label
    }
}

fn register(device_name: &str, desktop_id: &str, port: u16) -> Result<MdnsHandle, String> {
    let daemon = ServiceDaemon::new().map_err(|e| e.to_string())?;
    let host = format!("{}.local.", host_label(&crate::settings::default_device_name()));
    let mut props = HashMap::new();
    props.insert("id".to_string(), desktop_id.to_string());
    props.insert("name".to_string(), device_name.to_string());
    props.insert("v".to_string(), PROTOCOL_VERSION.to_string());
    props.insert("os".to_string(), os_name().to_string());

    let info = ServiceInfo::new(MDNS_SERVICE_TYPE, device_name, &host, "", port, props)
        .map_err(|e| e.to_string())?
        .enable_addr_auto();
    let fullname = info.get_fullname().to_string();
    daemon.register(info).map_err(|e| e.to_string())?;
    log::info!("mDNS: advertising `{fullname}` on port {port}");
    Ok(MdnsHandle { daemon, fullname })
}

/// (Re)register the service with the current settings.
pub fn refresh(app: &AppHandle) {
    let st = state(app);
    let settings = st.settings();
    let desktop_id = st.identity.read().desktop_id.clone();
    // Drop the old registration first (sends goodbye packets).
    st.mdns.lock().take();
    if !matches!(
        settings.connection_mode,
        ConnectionMode::Auto | ConnectionMode::Wifi
    ) {
        log::info!(
            "mDNS paused in `{}` connection mode",
            settings.connection_mode.as_str()
        );
        return;
    }
    match register(&settings.device_name, &desktop_id, settings.port) {
        Ok(h) => *st.mdns.lock() = Some(h),
        Err(e) => log::error!("mDNS registration failed: {e}"),
    }
}
