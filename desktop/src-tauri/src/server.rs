//! Local WebSocket + HTTP server (tokio + tokio-tungstenite) with shared auth helpers.

use crate::handlers::handle_incoming;
use crate::protocol::{
    close_code, kind, os_name, ActiveTransport, AuthPayload, AuthResultPayload, Envelope,
    PingPayload, PROTOCOL_VERSION,
};
use crate::settings::ConnectionMode;
use crate::state::{state, DeviceInfo, Outbound, ServerStatus};
use futures_util::{SinkExt, StreamExt};
use std::net::SocketAddr;
use std::time::Duration;
use subtle::ConstantTimeEq;
use tauri::AppHandle;
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::mpsc;
use tokio::time::timeout;
use tokio_tungstenite::tungstenite::protocol::frame::coding::CloseCode;
use tokio_tungstenite::tungstenite::protocol::{CloseFrame, WebSocketConfig};
use tokio_tungstenite::tungstenite::Message;

pub(crate) const AUTH_TIMEOUT: Duration = Duration::from_secs(10);
pub(crate) const PING_INTERVAL: Duration = Duration::from_secs(15);
pub(crate) const IDLE_TIMEOUT: Duration = Duration::from_secs(45);
pub(crate) const MAX_FRAME: usize = 4 * 1024 * 1024;

/// (Re)start the TCP listener according to the configured port & connection mode.
pub fn restart(app: &AppHandle) {
    let st = state(app);
    if let Some(task) = st.server_task.lock().take() {
        task.abort();
    }
    let settings = st.settings();
    let port = settings.port;
    let mode = settings.connection_mode;

    if mode == ConnectionMode::Bluetooth {
        log::info!("WebSocket/HTTP listener paused in Bluetooth-only mode");
        st.set_server_status(
            app,
            ServerStatus {
                running: false,
                port,
                error: None,
            },
        );
        return;
    }

    let addr = if mode == ConnectionMode::Usb {
        SocketAddr::from(([127, 0, 0, 1], port))
    } else {
        SocketAddr::from(([0, 0, 0, 0], port))
    };

    let handle = app.clone();
    let task = tauri::async_runtime::spawn(async move {
        match TcpListener::bind(addr).await {
            Ok(listener) => {
                log::info!("WebSocket server listening on {addr} (mode: {})", mode.as_str());
                state(&handle).set_server_status(
                    &handle,
                    ServerStatus {
                        running: true,
                        port,
                        error: None,
                    },
                );
                accept_loop(handle, listener).await;
            }
            Err(e) => {
                log::error!("failed to bind {addr}: {e}");
                state(&handle).set_server_status(
                    &handle,
                    ServerStatus {
                        running: false,
                        port,
                        error: Some(format!("Port {port} unavailable: {e}")),
                    },
                );
            }
        }
    });
    *st.server_task.lock() = Some(task);
}

async fn accept_loop(app: AppHandle, listener: TcpListener) {
    loop {
        match listener.accept().await {
            Ok((stream, peer)) => {
                let _ = stream.set_nodelay(true);
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    match is_http_file_route(&stream).await {
                        Ok(true) => {
                            crate::files::handle_http_connection(app, stream, peer).await;
                        }
                        Ok(false) => {
                            if let Err(e) = handle_connection(app, stream, peer).await {
                                log::info!("connection {peer} ended: {e}");
                            }
                        }
                        Err(e) => {
                            log::info!("connection {peer} closed before headers: {e}");
                        }
                    }
                });
            }
            Err(e) => {
                log::warn!("accept failed: {e}");
                tokio::time::sleep(Duration::from_millis(200)).await;
            }
        }
    }
}

/// Peek initial HTTP bytes on the accepted TCP socket without consuming them,
/// routing `/api/files/*` non-upgrade requests to our HTTP streaming handler
/// while preserving the exact WebSocket upgrade stream for `tokio-tungstenite`.
async fn is_http_file_route(stream: &TcpStream) -> Result<bool, String> {
    let mut buf = [0u8; 2048];
    let n = timeout(Duration::from_secs(5), async {
        loop {
            let n = stream.peek(&mut buf).await.map_err(|e| e.to_string())?;
            if n == 0 {
                return Err("closed before request headers".to_string());
            }
            if buf[..n].windows(4).any(|w| w == b"\r\n\r\n") || n >= buf.len() {
                return Ok(n);
            }
            // Wait briefly for remaining header bytes if fragmented.
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    })
    .await
    .map_err(|_| "header peek timeout".to_string())??;

    let mut headers = [httparse::EMPTY_HEADER; 32];
    let mut req = httparse::Request::new(&mut headers);
    let _ = req.parse(&buf[..n]);
    let path = req.path.unwrap_or_default();
    let is_ws_upgrade = req.headers.iter().any(|h| {
        h.name.eq_ignore_ascii_case("upgrade")
            && String::from_utf8_lossy(h.value)
                .trim()
                .eq_ignore_ascii_case("websocket")
    });

    Ok(!is_ws_upgrade && path.starts_with("/api/files/"))
}

fn close_msg(code: u16, reason: &str) -> Message {
    Message::Close(Some(CloseFrame {
        code: CloseCode::from(code),
        reason: reason.to_string().into(),
    }))
}

pub(crate) fn build_auth_result_json(app: &AppHandle, ok: bool, reason: Option<&str>) -> String {
    let st = state(app);
    let payload = AuthResultPayload {
        ok,
        reason: reason.map(str::to_string),
        desktop_id: st.identity.read().desktop_id.clone(),
        desktop_name: st.settings().device_name,
        os: os_name().into(),
        protocol_version: PROTOCOL_VERSION,
    };
    Envelope::new(kind::AUTH_RESULT, payload).to_json()
}

pub(crate) fn verify_auth_frame(
    app: &AppHandle,
    raw: &str,
) -> Result<AuthPayload, (u16, &'static str, String)> {
    let auth = serde_json::from_str::<Envelope>(raw)
        .ok()
        .filter(|e| e.kind == kind::AUTH)
        .and_then(|e| e.parse_payload::<AuthPayload>().ok())
        .ok_or_else(|| {
            (
                close_code::MALFORMED,
                "malformed",
                "first frame was not a valid auth packet".to_string(),
            )
        })?;

    let token_ok = {
        let st = state(app);
        let expected = st.identity.read().token.clone();
        bool::from(expected.as_bytes().ct_eq(auth.token.as_bytes()))
    };
    if !token_ok {
        return Err((
            close_code::INVALID_TOKEN,
            "invalid_token",
            "invalid token".to_string(),
        ));
    }
    if auth.protocol_version != PROTOCOL_VERSION {
        return Err((
            close_code::UNSUPPORTED_VERSION,
            "unsupported_version",
            format!("unsupported protocol version {}", auth.protocol_version),
        ));
    }
    Ok(auth)
}

fn auth_result(app: &AppHandle, ok: bool, reason: Option<&str>) -> Message {
    Message::Text(build_auth_result_json(app, ok, reason).into())
}

async fn handle_connection(
    app: AppHandle,
    stream: TcpStream,
    peer: SocketAddr,
) -> Result<(), String> {
    let mut config = WebSocketConfig::default();
    config.max_message_size = Some(MAX_FRAME);
    config.max_frame_size = Some(MAX_FRAME);
    let ws = tokio_tungstenite::accept_async_with_config(stream, Some(config))
        .await
        .map_err(|e| format!("handshake failed: {e}"))?;
    let (mut sink, mut source) = ws.split();

    // ── 1. Authentication ────────────────────────────────────────────
    let first = match timeout(AUTH_TIMEOUT, source.next()).await {
        Err(_) => {
            let _ = sink.send(close_msg(close_code::AUTH_TIMEOUT, "auth timeout")).await;
            return Err("auth timeout".into());
        }
        Ok(None) => return Err("closed before auth".into()),
        Ok(Some(Err(e))) => return Err(e.to_string()),
        Ok(Some(Ok(m))) => m,
    };

    let raw_auth = match &first {
        Message::Text(t) => t.as_str(),
        _ => {
            let _ = sink.send(auth_result(&app, false, Some("malformed"))).await;
            let _ = sink.send(close_msg(close_code::MALFORMED, "expected auth")).await;
            return Err("first frame was not text".into());
        }
    };

    let auth = match verify_auth_frame(&app, raw_auth) {
        Ok(a) => a,
        Err((code, reason_slug, err_msg)) => {
            let _ = sink.send(auth_result(&app, false, Some(reason_slug))).await;
            let _ = sink.send(close_msg(code, reason_slug)).await;
            return Err(err_msg);
        }
    };

    let is_usb = peer.ip().is_loopback()
        || auth
            .transport
            .as_deref()
            .is_some_and(|t| t.eq_ignore_ascii_case("usb"));
    let current_mode = state(&app).settings().connection_mode;
    if current_mode == ConnectionMode::Wifi && is_usb {
        let _ = sink.send(close_msg(close_code::NORMAL, "wifi_only_mode")).await;
        return Err("rejected USB loopback connection in Wi-Fi mode".into());
    }
    if current_mode == ConnectionMode::Usb && !is_usb {
        let _ = sink.send(close_msg(close_code::NORMAL, "usb_only_mode")).await;
        return Err("rejected LAN connection in USB mode".into());
    }
    let active_transport = if is_usb {
        ActiveTransport::Usb
    } else {
        ActiveTransport::Wifi
    };

    sink.send(auth_result(&app, true, None))
        .await
        .map_err(|e| e.to_string())?;

    // ── 2. Session ───────────────────────────────────────────────────
    let (tx, mut rx) = mpsc::unbounded_channel::<Outbound>();
    let remote_label = if is_usb {
        "127.0.0.1 (USB)".to_string()
    } else {
        peer.ip().to_string()
    };
    let conn_id = state(&app).register_connection(
        &app,
        DeviceInfo::from(&auth),
        tx.clone(),
        active_transport,
        Some(remote_label),
    );
    log::info!(
        "device `{}` connected via {} from {peer}",
        auth.device_name,
        active_transport.label()
    );

    // Writer: drains the outbound queue into the socket.
    let writer = tauri::async_runtime::spawn(async move {
        while let Some(out) = rx.recv().await {
            let res = match out {
                Outbound::Packet(json) => sink.send(Message::Text(json.into())).await,
                Outbound::Close(code, reason) => {
                    let _ = sink.send(close_msg(code, &reason)).await;
                    break;
                }
            };
            if res.is_err() {
                break;
            }
        }
        let _ = sink.close().await;
    });

    // Heartbeat.
    let hb_tx = tx.clone();
    drop(tx);
    let heartbeat = tauri::async_runtime::spawn(async move {
        let mut nonce: u64 = 0;
        let mut ticker = tokio::time::interval(PING_INTERVAL);
        ticker.tick().await;
        loop {
            ticker.tick().await;
            nonce += 1;
            let ping = Envelope::new(
                kind::PING,
                PingPayload {
                    nonce: Some(nonce.into()),
                },
            );
            if hb_tx.send(Outbound::Packet(ping.to_json())).is_err() {
                break;
            }
        }
    });

    // Reader.
    let end_reason = loop {
        match timeout(IDLE_TIMEOUT, source.next()).await {
            Err(_) => break "idle timeout".to_string(),
            Ok(None) => break "closed".to_string(),
            Ok(Some(Err(e))) => break e.to_string(),
            Ok(Some(Ok(msg))) => match msg {
                Message::Text(t) => match serde_json::from_str::<Envelope>(t.as_str()) {
                    Ok(env) => handle_incoming(&app, env),
                    Err(e) => log::warn!("malformed packet from {peer}: {e}"),
                },
                Message::Close(_) => break "peer closed".to_string(),
                // Ping/Pong frames are answered by tungstenite; binary unsupported.
                _ => {}
            },
        }
    };

    heartbeat.abort();
    state(&app).unregister_connection(&app, conn_id);
    // Dropping the last sender ends the writer (if still running).
    let _ = timeout(Duration::from_secs(2), writer).await;
    Err(end_reason)
}
