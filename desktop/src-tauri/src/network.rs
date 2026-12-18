//! LAN address detection.

use std::net::{IpAddr, Ipv4Addr, UdpSocket};

/// Interfaces that are almost never reachable from a phone on the same Wi-Fi.
const VIRTUAL_PREFIXES: &[&str] = &[
    "docker", "veth", "br-", "virbr", "vmnet", "vboxnet", "lo", "tun", "tap", "wg", "tailscale",
    "zt", "utun", "vEthernet", "VirtualBox", "VMware", "Loopback",
];

fn usable(ip: &Ipv4Addr) -> bool {
    !ip.is_loopback() && !ip.is_link_local() && !ip.is_unspecified() && !ip.is_multicast()
}

/// The source address the OS would use for outbound traffic. No packets are
/// sent: `connect` on UDP only selects a route.
fn route_ipv4() -> Option<Ipv4Addr> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("192.0.2.1:9").ok()?; // TEST-NET-1, never routed for real
    match socket.local_addr().ok()?.ip() {
        IpAddr::V4(ip) if usable(&ip) => Some(ip),
        _ => None,
    }
}

/// Returns `(primary, alternatives)`.
pub fn lan_ipv4() -> (String, Vec<String>) {
    let mut candidates: Vec<Ipv4Addr> = local_ip_address::list_afinet_netifas()
        .unwrap_or_default()
        .into_iter()
        .filter(|(name, _)| !VIRTUAL_PREFIXES.iter().any(|p| name.starts_with(p)))
        .filter_map(|(_, ip)| match ip {
            IpAddr::V4(v4) if usable(&v4) => Some(v4),
            _ => None,
        })
        .collect();
    // Private ranges first.
    candidates.sort_by_key(|ip| !ip.is_private());
    candidates.dedup();

    let primary = route_ipv4()
        .or_else(|| candidates.first().copied())
        .unwrap_or(Ipv4Addr::LOCALHOST);
    let alt = candidates
        .into_iter()
        .filter(|ip| *ip != primary)
        .map(|ip| ip.to_string())
        .collect();
    (primary.to_string(), alt)
}
