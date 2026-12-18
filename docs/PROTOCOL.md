# Seam Protocol — v1

> **Status:** Phase 1 & Phase 2 (Calls, Contacts, SMS & File Transfer) · Single source of truth for the Desktop ⇄ Android link.
> Every implementation (Rust desktop, Kotlin Android) MUST follow this document.
> When the protocol changes, bump `protocolVersion` and update this file first.

| Item               | Value                                                              |
| ------------------ | ------------------------------------------------------------------ |
| Protocol version   | `1`                                                                |
| `Transport`        | WebSocket (Wi-Fi / USB `adb reverse`) + HTTP/1.1 Binary Streaming + Bluetooth Classic RFCOMM/SPP |
| Bluetooth SPP UUID | `8f3c6a10-4b2e-4c9d-9a71-50756c73654c`                             |
| Encoding           | UTF-8 JSON text frames (WebSocket), 4-byte BE length + UTF-8 JSON (RFCOMM), raw HTTP/1.1 streaming bodies |
| Default port       | `51820` (TCP, user configurable)                                   |
| mDNS service type  | `_seam._tcp.local.`                                           |
| Roles              | **Desktop = server**, **Android = client**                         |

---

## 1. Topology & Lifecycle

Seam carries the exact same JSON `Envelope` protocol across three transports:

1. **Wi-Fi LAN:** WebSocket (`ws://<lan-ip>:<port>/`) + HTTP/1.1 file streaming (`http://<lan-ip>:<port>/api/files/*`).
2. **USB Cable (`adb reverse`):** WebSocket (`ws://127.0.0.1:<port>/`) + HTTP/1.1 file streaming (`http://127.0.0.1:<port>/api/files/*`) tunneled over USB via `adb reverse tcp:<port> tcp:<port>`.
3. **Bluetooth Classic (RFCOMM / SPP):** Service UUID `8f3c6a10-4b2e-4c9d-9a71-50756c73654c`, framed as **4-byte big-endian unsigned integer (`u32`) length prefix + UTF-8 JSON `Envelope`** (max frame 4 MiB). High-bandwidth HTTP file streaming is unavailable over Bluetooth.

```mermaid
sequenceDiagram
    participant A as Android (client)
    participant D as Desktop (server)
    Note over A,D: 1. Discovery — QR scan or mDNS browse
    A->>D: WebSocket connect ws://host:port/
    A->>D: auth { token, device info }
    D-->>A: auth_result { ok: true, desktop info }
    A->>D: device_status
    loop Session
        A->>D: notification_posted / notification_removed / clipboard_update
        D-->>A: notification_reply / notification_dismiss / clipboard_update
        A->>D: call_state_changed / call_log_response / contacts_response
        D-->>A: call_action / call_log_request / contacts_request
        A->>D: sms_threads_response / sms_messages_response / sms_send_result / sms_updated
        D-->>A: sms_threads_request / sms_messages_request / sms_send
        D-->>A: file_offer / file_cancel
        A->>D: file_upload_init / file_progress / file_complete / file_cancel
        Note over A,D: Binary bytes stream over HTTP/1.1 on the same TCP port (:51820)
        D-->>A: ping (every 15 s)
        A->>D: pong
    end
```

1. The desktop runs a WebSocket server bound to `0.0.0.0:<port>`. Any request path is accepted; clients SHOULD use `/`.
2. The client MUST send an `auth` packet as its **first frame within 10 seconds**, otherwise the server closes the socket (close code `4001`).
3. The server replies with `auth_result`. On failure the server closes with code `4003`.
4. Only **one** authenticated phone is active at a time in Phase 1. A newly authenticated connection replaces the previous one (old socket closed with `4000`, reason `replaced`).
5. Heartbeat: the desktop sends `ping` every **15 s**. Either side MAY send `ping`; the receiver MUST answer with `pong` echoing `payload.nonce`. If a peer receives no frame at all for **45 s** it SHOULD close the connection and (client) reconnect with exponential backoff (1 s → 2 s → 4 s … max 30 s).

### Close codes

| Code   | Meaning                                         |
| ------ | ----------------------------------------------- |
| `1000` | Normal closure (user disconnected)              |
| `4000` | Replaced by a newer session                     |
| `4001` | Auth timeout                                    |
| `4002` | Malformed / first frame was not `auth`          |
| `4003` | Invalid token                                   |
| `4004` | Unsupported protocol version                    |
| `4005` | Token revoked (user regenerated the token)      |

---

## 2. Discovery

### 2.1 QR Pairing payload

The desktop renders a QR code whose content is a compact **JSON object** (UTF-8):

```json
{
  "pl": 1,
  "host": "192.168.1.42",
  "alt": ["10.0.0.5"],
  "port": 51820,
  "token": "q8Vb3XzK9pLmN2rT7wYc4dFh6jGs1aEu",
  "name": "Amin's Workstation",
  "id": "5d7c0e9a-3b1f-4c55-9a52-3f0f0b7a6c11",
  "bt": "AA:BB:CC:DD:EE:FF"
}
```

| Field   | Type       | Required | Description                                                                 |
| ------- | ---------- | -------- | --------------------------------------------------------------------------- |
| `pl`    | `integer`  | ✔        | Protocol version (`1`). Clients MUST refuse unknown majors.                 |
| `host`  | `string`   | ✔        | Preferred LAN IPv4 of the desktop (falls back to `"127.0.0.1"` if offline). |
| `alt`   | `string[]` | ✖        | Other candidate IPv4 addresses (try in order if `host` fails).              |
| `port`  | `integer`  | ✔        | WebSocket port.                                                             |
| `token` | `string`   | ✔        | Shared secret (32 chars `[A-Za-z0-9]`). Store securely on phone.            |
| `name`  | `string`   | ✔        | Desktop display name.                                                       |
| `id`    | `string`   | ✔        | Stable desktop UUID (survives token regeneration).                          |
| `bt`    | `string?`  | ✖        | Desktop Bluetooth adapter MAC address (pairs Wi-Fi, USB, and Bluetooth).    |

After scanning, the phone persists `{id, token, name}` and uses mDNS (by `id`) to find the desktop again when its IP changes.

### 2.2 mDNS / DNS-SD

| Field         | Value                                                  |
| ------------- | ------------------------------------------------------ |
| Service type  | `_seam._tcp.local.`                               |
| Instance name | Desktop display name (e.g. `Amin's Workstation`)       |
| Port          | WebSocket port                                         |
| TXT `id`      | Desktop UUID                                           |
| TXT `name`    | Desktop display name                                   |
| TXT `v`       | Protocol version (`1`)                                 |
| TXT `os`      | `linux` \| `windows` \| `macos`                         |

The token is **never** broadcast over mDNS. A phone that discovered a desktop via mDNS but has no token for its `id` must pair via QR (or manual token entry) first.

---

## 3. Packet Envelope

Every frame is one JSON object with this envelope:

```json
{
  "v": 1,
  "type": "notification_posted",
  "id": "0b8f0d6e-6a4f-4d0e-9e4c-0e1f2a3b4c5d",
  "ts": 1765665000000,
  "payload": { }
}
```

| Field     | Type      | Required | Description                                                  |
| --------- | --------- | -------- | ------------------------------------------------------------ |
| `v`       | `integer` | ✔        | Protocol version.                                            |
| `type`    | `string`  | ✔        | Packet type (see §4). `snake_case`.                          |
| `id`      | `string`  | ✔        | Unique packet id (UUID v4 recommended).                      |
| `ts`      | `integer` | ✔        | Sender Unix time in **milliseconds**.                        |
| `payload` | `object`  | ✔        | Type-specific body. Use `{}` when empty.                     |

Rules:

- Unknown `type` values MUST be ignored (forward compatibility).
- Unknown fields inside `payload` MUST be ignored.
- Optional fields MAY be omitted or `null`.
- All strings are UTF-8 and may contain RTL text (Persian/Arabic). Do **not** strip bidi characters.

---

## 4. Packet Types

Direction legend: **A→D** Android to Desktop · **D→A** Desktop to Android · **⇄** both.

| Type                   | Direction | Purpose                                     |
| ---------------------- | --------- | ------------------------------------------- |
| `auth`                 | A→D       | Authenticate with shared token              |
| `auth_result`          | D→A       | Result of authentication                    |
| `device_status`        | A→D       | Battery / network snapshot                  |
| `notification_posted`  | A→D       | A notification was posted or updated        |
| `notification_removed` | A→D       | A notification was removed on the phone     |
| `notification_reply`   | D→A       | Send an inline (RemoteInput) reply          |
| `notification_dismiss` | D→A       | Dismiss a notification on the phone         |
| `clipboard_update`     | ⇄         | Clipboard text changed on the sender        |
| `call_state_changed`   | A→D       | Active phone call state transition          |
| `call_action`          | D→A       | Answer, reject, end, silence, or dial a call|
| `call_log_request`     | D→A       | Request recent call history from phone      |
| `call_log_response`    | A→D       | Call log entries returned by phone          |
| `contacts_request`     | D→A       | Request phone contacts index                |
| `contacts_response`    | A→D       | Lightweight contacts list returned by phone |
| `sms_threads_request`  | D→A       | Request recent SMS conversation threads     |
| `sms_threads_response` | A→D       | SMS thread list and active SIM metadata     |
| `sms_messages_request` | D→A       | Request chronological messages for a thread |
| `sms_messages_response`| A→D       | Messages in a conversation thread           |
| `sms_send`             | D→A       | Send an SMS (including multipart Unicode)   |
| `sms_send_result`      | A→D       | Actual delivery status for `sms_send`       |
| `sms_updated`          | A→D       | Real-time SMS received or sent notification |
| `file_offer`           | D→A       | Desktop offers a file for HTTP `GET` pull   |
| `file_upload_init`     | A→D       | Android announces an HTTP `PUT` file upload |
| `file_progress`        | A→D       | Throttled byte progress during pull/push    |
| `file_complete`        | ⇄         | Transfer completed or failed                |
| `file_cancel`          | ⇄         | Cancel an active file transfer              |
| `ping` / `pong`        | ⇄         | Heartbeat / latency                         |
| `error`                | ⇄         | Non-fatal error report                      |

### 4.1 `auth` (A→D)

```json
{
  "v": 1, "type": "auth", "id": "…", "ts": 1765665000000,
  "payload": {
    "token": "q8Vb3XzK9pLmN2rT7wYc4dFh6jGs1aEu",
    "deviceId": "a1b2c3d4e5f60718",
    "deviceName": "Pixel 8 Pro",
    "model": "Google Pixel 8 Pro",
    "platform": "android",
    "osVersion": "15",
    "appVersion": "0.1.0",
    "protocolVersion": 1,
    "transport": "wifi"
  }
}
```

| Field             | Type      | Required | Notes                                                 |
| ----------------- | --------- | -------- | ----------------------------------------------------- |
| `token`           | `string`  | ✔        | From QR payload.                                      |
| `deviceId`        | `string`  | ✔        | Stable per-install id.                                |
| `deviceName`      | `string`  | ✔        | User-visible name.                                    |
| `model`           | `string`  | ✖        | `Build.MANUFACTURER + Build.MODEL`.                   |
| `platform`        | `string`  | ✔        | `"android"`.                                          |
| `osVersion`       | `string`  | ✖        | e.g. `"15"`.                                          |
| `appVersion`      | `string`  | ✖        | Client app version.                                   |
| `protocolVersion` | `integer` | ✔        | Must equal `1` for this spec.                         |
| `transport`       | `string`  | ✖        | `"wifi"` \| `"usb"` \| `"bluetooth"` (default `"wifi"`). |

### 4.2 `auth_result` (D→A)

```json
{
  "v": 1, "type": "auth_result", "id": "…", "ts": 1765665000005,
  "payload": {
    "ok": true,
    "reason": null,
    "desktopId": "5d7c0e9a-3b1f-4c55-9a52-3f0f0b7a6c11",
    "desktopName": "Amin's Workstation",
    "os": "linux",
    "protocolVersion": 1
  }
}
```

`reason` (when `ok=false`): `"invalid_token"` \| `"unsupported_version"` \| `"malformed"`.

### 4.3 `device_status` (A→D)

Sent right after successful auth, then whenever battery level/charging/network changes (throttle to ≥ 1 per 5 s).

```json
{
  "v": 1, "type": "device_status", "id": "…", "ts": 1765665001000,
  "payload": {
    "battery": { "level": 78, "charging": true },
    "network": { "type": "wifi", "ssid": "HomeNet-5G", "signal": 3 },
    "sims": [
      { "subscriptionId": 1, "displayName": "MCI (SIM 1)", "slotIndex": 0 }
    ]
  }
}
```

| Field               | Type       | Required | Notes                                                    |
| ------------------- | ---------- | -------- | -------------------------------------------------------- |
| `battery.level`     | `integer`  | ✔        | 0–100.                                                   |
| `battery.charging`  | `boolean`  | ✔        |                                                          |
| `network.type`      | `string`   | ✔        | `"wifi"` \| `"cellular"` \| `"ethernet"` \| `"none"`.    |
| `network.ssid`      | `string?`  | ✖        | Only if permission granted.                              |
| `network.signal`    | `integer?` | ✖        | 0–4 bars.                                                |
| `sims`              | `SimInfo[]`| ✖        | Active SIM cards (empty if unknown or permission absent).|

### 4.4 `notification_posted` (A→D)

Posted when a notification is created **or updated**. The desktop upserts by `key`.

```json
{
  "v": 1, "type": "notification_posted", "id": "…", "ts": 1765665002000,
  "payload": {
    "key": "0|org.telegram.messenger|1234|null|10123",
    "packageName": "org.telegram.messenger",
    "appName": "Telegram",
    "title": "Sara",
    "text": "سلام! امشب میای؟",
    "bigText": null,
    "subText": null,
    "postedAt": 1765665001950,
    "canReply": true,
    "isOngoing": false,
    "category": "msg",
    "iconBase64": null
  }
}
```

| Field         | Type       | Required | Notes                                                              |
| ------------- | ---------- | -------- | ------------------------------------------------------------------ |
| `key`         | `string`   | ✔        | `StatusBarNotification.getKey()`. Identity for reply/dismiss.      |
| `packageName` | `string`   | ✔        |                                                                    |
| `appName`     | `string`   | ✔        | Human readable app label.                                          |
| `title`       | `string`   | ✔        | May be empty string.                                               |
| `text`        | `string`   | ✔        | May be empty string.                                               |
| `bigText`     | `string?`  | ✖        | Expanded text if different from `text`.                            |
| `subText`     | `string?`  | ✖        |                                                                    |
| `postedAt`    | `integer`  | ✔        | `StatusBarNotification.postTime` (ms).                             |
| `canReply`    | `boolean`  | ✔        | `true` when a RemoteInput action is available.                     |
| `isOngoing`   | `boolean`  | ✖        | Ongoing notifications SHOULD NOT be forwarded by default.          |
| `category`    | `string?`  | ✖        | `Notification.category` (`msg`, `email`, `call`…).                  |
| `iconBase64`  | `string?`  | ✖        | PNG app icon, ≤ 96×96, base64 (no data-URI prefix).                |

The desktop runs its **Auto-OTP extractor** over `title + text + bigText` (see §6).

### 4.5 `notification_removed` (A→D)

```json
{ "v": 1, "type": "notification_removed", "id": "…", "ts": 1765665003000,
  "payload": { "key": "0|org.telegram.messenger|1234|null|10123" } }
```

### 4.6 `notification_reply` (D→A)

```json
{ "v": 1, "type": "notification_reply", "id": "…", "ts": 1765665004000,
  "payload": {
    "key": "0|org.telegram.messenger|1234|null|10123",
    "text": "آره، ساعت ۹ میام 👍"
  } }
```

The phone fills the notification's `RemoteInput` and fires its `PendingIntent`. On failure it SHOULD send an `error` packet with `code: "reply_failed"` and `ref` = this packet's `id`.

### 4.7 `notification_dismiss` (D→A)

```json
{ "v": 1, "type": "notification_dismiss", "id": "…", "ts": 1765665005000,
  "payload": { "key": "0|org.telegram.messenger|1234|null|10123" } }
```

The phone calls `NotificationListenerService.cancelNotification(key)`. It MUST NOT echo a `notification_removed` back for dismissals initiated by the desktop (the desktop already removed it), but doing so is harmless.

### 4.8 `clipboard_update` (⇄)

```json
{ "v": 1, "type": "clipboard_update", "id": "…", "ts": 1765665006000,
  "payload": {
    "text": "https://example.com/شروع",
    "source": "phone",
    "autoCopy": false
  } }
```

| Field      | Type      | Required | Notes                                                                                     |
| ---------- | --------- | -------- | ----------------------------------------------------------------------------------------- |
| `text`     | `string`  | ✔        | Plain text only in Phase 1. Max 1 MiB.                                                    |
| `source`   | `string`  | ✔        | `"phone"` \| `"desktop"`.                                                                 |
| `autoCopy` | `boolean` | ✖        | Default `false`. `true` when sent via explicit Share Sheet / text-selection `"Copy to PC"`. |

**Loop prevention (both sides MUST implement):** keep a hash of the last clipboard text that was either *applied from the peer* or *sent to the peer*. When the local clipboard watcher fires, skip sending if `hash(text) == lastHash`.

### 4.9 `ping` / `pong` (⇄)

```json
{ "v": 1, "type": "ping", "id": "…", "ts": 1765665007000, "payload": { "nonce": 42 } }
{ "v": 1, "type": "pong", "id": "…", "ts": 1765665007012, "payload": { "nonce": 42 } }
```

### 4.10 `error` (⇄)

```json
{ "v": 1, "type": "error", "id": "…", "ts": 1765665008000,
  "payload": { "code": "reply_failed", "message": "RemoteInput no longer valid", "ref": "<packet id>" } }
```

Common error codes:
- `reply_failed`: RemoteInput pending intent unavailable/expired.
- `permission_denied`: Missing requested Android permission (e.g. `READ_SMS` / `SEND_SMS`).
- `permission_denied_call_control`: Missing `READ_PHONE_STATE` / `ANSWER_PHONE_CALLS` / `CALL_PHONE`.
- `permission_denied_call_log`: Missing `READ_CALL_LOG`.
- `permission_denied_contacts`: Missing `READ_CONTACTS`.
- `call_action_failed`: Telecom action could not be completed.

### 4.11 `call_state_changed` (A→D)

Sent immediately whenever telephony state transitions (`ringing` → `active` → `idle`, or `dialing` → `active` → `idle`), and right after successful `auth` if a call is already in progress. Audio remains natively on the phone.

```json
{
  "v": 1, "type": "call_state_changed", "id": "…", "ts": 1765665010000,
  "payload": {
    "callId": "call-7f3a91",
    "state": "ringing",
    "direction": "incoming",
    "phoneNumber": "+989123456789",
    "contactName": "سارا راد",
    "photoBase64": null,
    "startedAt": 1765665010000,
    "connectedAt": null,
    "ringerSilenced": false
  }
}
```

| Field            | Type       | Required | Notes                                                                   |
| ---------------- | ---------- | -------- | ----------------------------------------------------------------------- |
| `callId`         | `string`   | ✔        | Stable call instance UUID until `idle`.                                 |
| `state`          | `string`   | ✔        | `"ringing"` \| `"dialing"` \| `"active"` \| `"idle"`.                   |
| `direction`      | `string`   | ✔        | `"incoming"` \| `"outgoing"`.                                           |
| `phoneNumber`    | `string`   | ✔        | Caller/callee number (empty string if hidden/unavailable).              |
| `contactName`    | `string?`  | ✖        | Resolved from `ContactsContract.PhoneLookup`.                           |
| `photoBase64`    | `string?`  | ✖        | Small ≤ 96×96 JPEG thumbnail, base64 without data-URI prefix.           |
| `startedAt`      | `integer`  | ✔        | Unix ms when call began ringing or dialing.                             |
| `connectedAt`    | `integer?` | ✖        | Unix ms when call became `active` (`OFFHOOK`), else `null`.             |
| `ringerSilenced` | `boolean`  | ✖        | Default `false`. `true` once `silence_ringer` has silenced the ringer.  |

### 4.12 `call_action` (D→A)

```json
{
  "v": 1, "type": "call_action", "id": "…", "ts": 1765665012000,
  "payload": {
    "action": "answer",
    "phoneNumber": null,
    "subscriptionId": null
  }
}
```

| Field            | Type       | Required | Notes                                                                                      |
| ---------------- | ---------- | -------- | ------------------------------------------------------------------------------------------ |
| `action`         | `string`   | ✔        | `"answer"` \| `"reject"` \| `"end"` \| `"silence_ringer"` \| `"dial"`.                     |
| `phoneNumber`    | `string?`  | ✖        | Required when `action == "dial"`. Placed via `TelecomManager.placeCall(...)`.              |
| `subscriptionId` | `integer?` | ✖        | Optional SIM `subscriptionId` when `action == "dial"` (`EXTRA_PHONE_ACCOUNT_HANDLE`).      |

### 4.13 `call_log_request` (D→A)

```json
{
  "v": 1, "type": "call_log_request", "id": "…", "ts": 1765665015000,
  "payload": { "requestId": "req-1", "limit": 100 }
}
```

### 4.14 `call_log_response` (A→D)

```json
{
  "v": 1, "type": "call_log_response", "id": "…", "ts": 1765665015120,
  "payload": {
    "requestId": "req-1",
    "items": [
      {
        "id": "412",
        "phoneNumber": "+989123456789",
        "contactName": "سارا راد",
        "callType": "incoming",
        "timestamp": 1765664800000,
        "durationSec": 94
      }
    ]
  }
}
```

`callType` is one of `"incoming"` \| `"outgoing"` \| `"missed"` \| `"rejected"`.

### 4.15 `contacts_request` (D→A)

```json
{
  "v": 1, "type": "contacts_request", "id": "…", "ts": 1765665016000,
  "payload": { "requestId": "req-2" }
}
```

### 4.16 `contacts_response` (A→D)

Contacts list entries are intentionally lightweight (no `photoBase64` thumbnails on list rows).

```json
{
  "v": 1, "type": "contacts_response", "id": "…", "ts": 1765665016140,
  "payload": {
    "requestId": "req-2",
    "items": [
      {
        "id": "104",
        "displayName": "سارا راد",
        "starred": true,
        "phones": [
          { "number": "+989123456789", "label": "Mobile" }
        ]
      }
    ]
  }
}
```

### 4.17 `sms_threads_request` (D→A)

```json
{
  "v": 1, "type": "sms_threads_request", "id": "…", "ts": 1765665020000,
  "payload": { "requestId": "req-sms-1", "limit": 50 }
}
```

### 4.18 `sms_threads_response` (A→D)

```json
{
  "v": 1, "type": "sms_threads_response", "id": "…", "ts": 1765665020110,
  "payload": {
    "requestId": "req-sms-1",
    "sims": [
      { "subscriptionId": 1, "displayName": "MCI (SIM 1)", "slotIndex": 0 }
    ],
    "threads": [
      {
        "threadId": "42",
        "address": "+989123456789",
        "contactName": "سارا راد",
        "snippet": "سلام! فایل طراحی رو دیدی؟",
        "timestamp": 1765665001000,
        "unreadCount": 1,
        "messageCount": 14
      }
    ]
  }
}
```

### 4.19 `sms_messages_request` (D→A)

```json
{
  "v": 1, "type": "sms_messages_request", "id": "…", "ts": 1765665021000,
  "payload": {
    "requestId": "req-sms-2",
    "threadId": "42",
    "address": "+989123456789",
    "limit": 100
  }
}
```

### 4.20 `sms_messages_response` (A→D)

Messages are returned in chronological order (`oldest -> newest`). `direction` is `"incoming"` \| `"outgoing"` and `status` is `"received"` \| `"sending"` \| `"sent"` \| `"failed"`.

```json
{
  "v": 1, "type": "sms_messages_response", "id": "…", "ts": 1765665021120,
  "payload": {
    "requestId": "req-sms-2",
    "threadId": "42",
    "address": "+989123456789",
    "contactName": "سارا راد",
    "messages": [
      {
        "id": "811",
        "threadId": "42",
        "address": "+989123456789",
        "body": "سلام! فایل طراحی رو دیدی؟",
        "timestamp": 1765665001000,
        "direction": "incoming",
        "status": "received",
        "read": false
      }
    ]
  }
}
```

### 4.21 `sms_send` (D→A)

```json
{
  "v": 1, "type": "sms_send", "id": "…", "ts": 1765665022000,
  "payload": {
    "requestId": "send-991",
    "address": "+989123456789",
    "body": "آره عالی بود 👍",
    "subscriptionId": 1
  }
}
```

### 4.22 `sms_send_result` (A→D)

```json
{
  "v": 1, "type": "sms_send_result", "id": "…", "ts": 1765665022650,
  "payload": {
    "requestId": "send-991",
    "success": true,
    "threadId": "42",
    "messageId": "812",
    "error": null
  }
}
```

### 4.23 `sms_updated` (A→D)

Emitted in real time when the phone's `Telephony.Sms` provider observes a newly received or sent message.

```json
{
  "v": 1, "type": "sms_updated", "id": "…", "ts": 1765665024000,
  "payload": {
    "threadId": "42",
    "address": "+989123456789",
    "contactName": "سارا راد",
    "latestMessage": {
      "id": "813",
      "threadId": "42",
      "address": "+989123456789",
      "body": "کد تایید شما: ۴۸۲۹۱۹",
      "timestamp": 1765665023900,
      "direction": "incoming",
      "status": "received",
      "read": false
    }
  }
}
```

### 4.24 `file_offer` (D→A)

Desktop announces a queued file available for Android to pull via `GET /api/files/download/{transferId}`.

```json
{
  "v": 1, "type": "file_offer", "id": "…", "ts": 1765665030000,
  "payload": {
    "transferId": "7a4e1c9d-4d8e-4e92-8b3d-2a7c5e81f101",
    "fileName": "Presentation.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 14820412
  }
}
```

### 4.25 `file_upload_init` (A→D)

Android registers an outgoing file transfer before streaming its bytes via `PUT /api/files/upload/{transferId}`.

```json
{
  "v": 1, "type": "file_upload_init", "id": "…", "ts": 1765665031000,
  "payload": {
    "transferId": "9f11a2bc-1e3c-4f21-9b88-1c3d5f77a002",
    "fileName": "IMG_20261214.jpg",
    "mimeType": "image/jpeg",
    "sizeBytes": 4219804
  }
}
```

### 4.26 `file_progress` (A→D)

Throttled (~200 ms) progress update sent while Android is downloading or uploading.

```json
{
  "v": 1, "type": "file_progress", "id": "…", "ts": 1765665031250,
  "payload": {
    "transferId": "7a4e1c9d-4d8e-4e92-8b3d-2a7c5e81f101",
    "bytesTransferred": 5242880,
    "totalBytes": 14820412
  }
}
```

### 4.27 `file_complete` (⇄)

```json
{
  "v": 1, "type": "file_complete", "id": "…", "ts": 1765665032000,
  "payload": {
    "transferId": "7a4e1c9d-4d8e-4e92-8b3d-2a7c5e81f101",
    "success": true,
    "savedLocation": "Downloads/Seam/Presentation.pdf",
    "error": null
  }
}
```

### 4.28 `file_cancel` (⇄)

```json
{
  "v": 1, "type": "file_cancel", "id": "…", "ts": 1765665032500,
  "payload": { "transferId": "7a4e1c9d-4d8e-4e92-8b3d-2a7c5e81f101" }
}
```

---

## 4A. HTTP/1.1 File Streaming Routes (Same Port `51820`)

The desktop listener multiplexes WebSocket upgrades and HTTP `/api/files/*` requests on the same TCP port (`51820`). No second firewall port is required.

- **Authentication:** Every `/api/files/*` request MUST include `Authorization: Bearer <token>` matching the paired token (constant-time comparison). Invalid or missing tokens return `401 Unauthorized`. Unknown/inactive `transferId` returns `404 Not Found`.
- `GET /api/files/download/{transferId}`: Streams desktop file bytes with `Content-Length` and `Content-Type` directly from disk.
- `PUT /api/files/upload/{transferId}`: Streams raw request body (supporting `Content-Length` and `Transfer-Encoding: chunked`) directly to a `.part` temp file in the configured download directory, then atomically renames to a sanitized, deduplicated filename on completion (deleting `.part` on cancel or error).

---

## 5. Security Model (Phase 1)

- The `token` is a 32-character random alphanumeric secret generated once by the desktop and persisted locally. It is only shared via QR code / manual entry.
- The server compares tokens in constant time.
- **Regenerate Token** immediately invalidates the old token and drops the active session with close code `4005`.
- Phase 1 traffic is plain `ws://` on the LAN. TLS (`wss://` with certificate pinning of a self-signed cert whose fingerprint is embedded in the QR payload) is planned for a later phase; the QR schema reserves the field `fp` for it.

## 6. Auto-OTP Extraction (desktop behaviour, informative)

1. Normalise digits: Persian `۰–۹` (U+06F0–U+06F9) and Arabic-Indic `٠–٩` (U+0660–U+0669) → ASCII `0–9`.
2. Require a keyword (case-insensitive): `otp`, `code`, `verification`, `verify`, `passcode`, `pin`, `one-time`, `رمز`, `کد`, `تایید`, `تأیید`, `پویا`, `یکبار`.
3. Pick the first standalone run of **4–8 digits** after the nearest keyword; fall back to the first standalone 4–8 digit run in the text. Runs that are part of grouped numbers (`1,250,000`) or longer digit runs are ignored.
4. On match: copy to the desktop clipboard (without syncing it back to the phone), raise a native notification and emit `otp_detected` to the UI.

## 7. Versioning

- `v` / `protocolVersion` is a single integer. Additive, backwards-compatible changes (new optional fields, new packet types) do **not** bump the version.
- Breaking changes bump the version; the desktop answers `auth_result { ok:false, reason:"unsupported_version" }` and closes with `4004`.
