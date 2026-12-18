<div align="center">

<p>
  <strong>English</strong> | <a href="./README.fa.md">فارسی</a>
</p>

<p align="center">
  <img src="./docs/screenshots/hero-banner.jpg" alt="Seam — Local-first desktop companion for Android" width="100%" />
</p>

<p>
  <a href="https://github.com/amzolfaghari/Seam/releases/latest"><img src="https://img.shields.io/github/v/release/amzolfaghari/Seam?style=flat-square&color=6366F1&label=Release" alt="Latest Release" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/amzolfaghari/Seam?style=flat-square&color=10B981&label=License" alt="MIT License" /></a>
  <a href="https://github.com/amzolfaghari/Seam/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/amzolfaghari/Seam/release.yml?style=flat-square&label=Release%20CI" alt="Release CI" /></a>
  <img src="https://img.shields.io/badge/Platform-Linux%20%7C%20Android-09090B?style=flat-square" alt="Platforms: Linux and Android" />
  <img src="https://img.shields.io/badge/Stack-Rust%20%C2%B7%20Tauri%20v2%20%C2%B7%20Kotlin%20Compose-4F46E5?style=flat-square" alt="Tech Stack" />
</p>

<p>
  <a href="https://github.com/amzolfaghari/Seam/releases/latest">Download Latest Release</a> ·
  <a href="#android-permissions--trust-guide">Permissions &amp; Privacy</a> ·
  <a href="#quick-start-3-steps">Quick Start</a> ·
  <a href="#troubleshooting--faq">Troubleshooting</a>
</p>

</div>

---

## Table of Contents

- [What is Seam?](#what-is-seam)
- [Screenshots](#screenshots)
- [Key Features](#key-features)
- [Privacy, Security & Architecture](#privacy-security--architecture)
- [Android Permissions & Trust Guide](#android-permissions--trust-guide)
- [Installation & Quick Start](#installation--quick-start)
- [Troubleshooting & FAQ](#troubleshooting--faq)
- [Building from Source](#building-from-source)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

---

## What is Seam?

**Seam** links your Android phone and Linux desktop directly over your local Wi-Fi network, a USB cable, or Bluetooth—without cloud servers, user accounts, or telemetry.

Built with **Rust + Tauri v2 + React/TypeScript** on desktop and native **Kotlin + Jetpack Compose** on Android, Seam is designed as a clean, responsive, open-source alternative to proprietary phone-link suites.

---

## Screenshots

<table>
  <thead>
    <tr>
      <th align="center">Desktop (Dark Mode)</th>
      <th align="center">Desktop (Light Mode)</th>
      <th align="center">Android App</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center">
        <img src="./docs/screenshots/desktop-dark.png" alt="Seam Desktop Dark Mode" width="320" />
      </td>
      <td align="center">
        <img src="./docs/screenshots/desktop-light.png" alt="Seam Desktop Light Mode" width="320" />
      </td>
      <td align="center">
        <img src="./docs/screenshots/android.png" alt="Seam Android App" width="180" />
      </td>
    </tr>
  </tbody>
</table>

---

## Key Features

| Category | Capabilities |
| :--- | :--- |
| **Live Notifications & Auto-OTP** | Real-time floating toast popups on desktop (Wayland Layer Shell on KDE/Hyprland/Sway, top-right fallback on GNOME/X11) with inline **Direct Reply**, **Dismiss Sync**, **Auto-OTP extraction** (English & Persian `۰-۹` digits) with 1-click copy, and native Linux audio cues (`pw-play` / `paplay` / `canberra-gtk-play`). |
| **Bidirectional Clipboard** | Push clipboard text between PC and phone with echo-loop prevention, opt-in desktop clipboard confirmation toasts, Android Quick Settings tile, and Android Share Sheet / text-selection **`Copy to PC`**. |
| **High-Speed File Transfers** | Chunked HTTP/1.1 streaming multiplexed on port `51820` with desktop drag-and-drop, Android Share Sheet **`Send to PC`**, in-app transfer history, completion notifications, and **Open File** / **Open Folder** actions. |
| **Dual-SIM Calls & SMS** | Live incoming/active call overlay (**Answer**, **Reject**, **End**, **Silence Ringer**), recent call log, click-to-dial, contacts browser, dual-SIM SMS thread sync, and multipart/Persian SMS sending. |
| **Screen Mirroring** | Powered by `adb` + `scrcpy` with quality presets, 1-click Wireless ADB switching, virtual-display single-app streaming, and quick hardware remote controls. |
| **Multi-Transport Connectivity** | Automatic priority switching across **USB Cable** (`adb reverse`), **Wi-Fi LAN** (`_seam._tcp.local.` mDNS discovery), and **Bluetooth Classic (RFCOMM/SPP)** with a single QR scan. |
| **Polished UI/UX** | Cohesive **Dark**, **Light**, and **System** themes, full **English** & **Persian (`fa`) RTL** localization (bundled Vazirmatn typography), and `dir="auto"` BiDi text handling. |

---

## Privacy, Security & Architecture

- **100% Local Traffic:** Every packet, notification, SMS, contact, and file moves strictly between your phone and your PC over your LAN, USB cable, or direct Bluetooth link. Nothing is ever sent to external servers.
- **Token-Authenticated Pairing:** Desktop generates a persistent shared secret token encoded in the pairing QR code (`pl: 1`). Incoming WebSocket/RFCOMM connections must authenticate within 10 seconds (`auth` → `auth_result`), and every HTTP file stream requires `Authorization: Bearer <token>`.
- **Single-Port Multiplexing (`51820/tcp`):** Desktop runs a Tokio-based listener in Rust that handles both WebSocket JSON control frames and chunked HTTP/1.1 file streaming on the same TCP port (`51820`).
- **Transport Security Note:** LAN Wi-Fi traffic currently uses token-authenticated plaintext WebSocket (`ws://`) and HTTP (`http://`) without TLS. On untrusted public Wi-Fi networks, prefer **USB Cable** mode (which tunnels over loopback `127.0.0.1` via `adb reverse`).
- **Modular Clients:**
  - **Desktop (`/desktop`):** Rust backend (`src-tauri`) manages WebSocket/HTTP, Bluetooth RFCOMM (`bluer`), `adb` reverse bridging, `mdns-sd` discovery, `arboard` clipboard sync, and native toast/audio playback; React + TypeScript + Zustand renders the UI.
  - **Android (`/android`):** Seam's background sync service maintains the persistent link alongside the notification listener, call/SMS/file managers, and Jetpack Compose UI.
  - **Shared Spec:** Full wire schema is documented in [`docs/PROTOCOL.md`](./docs/PROTOCOL.md).

---

## Android Permissions & Trust Guide

Because Seam is distributed directly via GitHub Releases rather than Google Play, every permission declared in [`AndroidManifest.xml`](./android/app/src/main/AndroidManifest.xml) is documented below so you know exactly why it exists and what is optional.

| Permission | What It Enables | Required / Optional | Privacy Guarantee |
| :--- | :--- | :--- | :--- |
| `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE` | Local Wi-Fi WebSocket link, HTTP file streaming, and mDNS (`_seam._tcp.`) discovery | **Required** (for Wi-Fi) | Local LAN only; zero internet/cloud endpoints. |
| `BLUETOOTH`, `BLUETOOTH_ADMIN`, `BLUETOOTH_CONNECT`, `BLUETOOTH_SCAN` (`neverForLocation`) | Connect to your paired PC wirelessly over Bluetooth RFCOMM | **Optional** | Used only for direct paired-PC link; `neverForLocation` flag prevents location scanning. |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `POST_NOTIFICATIONS` | Keeps the background companion link alive and shows transfer progress notifications | **Recommended** | Silent local status indicator only. |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | Prevents Android from killing the background sync service when the screen is off | **Optional** | Keeps notifications and calls reliable. |
| `CAMERA` | Scans the desktop QR code for instant pairing | **Optional** | Camera stays off except while QR viewfinder is open; manual entry works without it. |
| `BIND_NOTIFICATION_LISTENER_SERVICE` | Mirrors phone notifications to desktop and sends inline replies | **Optional** | Read in memory and forwarded only to your paired PC. |
| `READ_PHONE_STATE`, `ANSWER_PHONE_CALLS`, `CALL_PHONE`, `READ_CALL_LOG`, `READ_CONTACTS` | Live caller overlay, answer/reject/dial controls, call history, and caller names | **Optional** | Queried on demand and sent only to your paired PC. |
| `READ_SMS`, `SEND_SMS`, `RECEIVE_SMS` | Syncs SMS threads and sends replies (including long/Persian SMS) from desktop | **Optional** | Synced only with your paired PC; never stored externally. |

> [!IMPORTANT]
> **Android 13+ Restricted Settings (Sideloaded APKs)**
>
> When installing an APK from GitHub outside Google Play on Android 13 or newer, Android displays *"For your security, this setting is currently unavailable"* if you try to toggle **Notification Access** right away. This is a standard Android safeguard for all sideloaded apps.
>
> **How to enable it in 3 steps:**
> 1. Open Android **Settings → Apps → Seam** (or tap **Open App Info** inside Seam's Notification Access card).
> 2. Tap the **⋮** menu in the top-right corner and select **Allow restricted settings**.
> 3. Return to Seam → **Settings → Permissions** and enable **Notification Access**.

> [!TIP]
> **Verifiable Builds:** All official release `.apk`, `.AppImage`, `.deb`, and `.rpm` artifacts are compiled publicly from this repository by [GitHub Actions](./.github/workflows/release.yml). You can inspect the workflow and compare SHA-256 checksums on the [Releases](https://github.com/amzolfaghari/Seam/releases) page.

---

## Installation & Quick Start

Download the latest release files from [**Latest GitHub Release**](https://github.com/amzolfaghari/Seam/releases/latest):

### Linux Desktop

#### Universal `.AppImage`
```bash
chmod +x Seam_*.AppImage
./Seam_*.AppImage
```
> **Tip:** Use [Gear Lever](https://flathub.org/apps/it.mijorus.gearlever) to integrate the `.AppImage` into your app launcher with one click.

#### Debian / Ubuntu (`.deb`)
```bash
sudo apt install ./Seam_*.deb
```

#### Fedora / RHEL (`.rpm`)
```bash
sudo dnf install ./Seam-*.rpm
```

### Android App

1. Download `Seam-vX.X.X-android.apk` from the latest release and open it on Android 8.0+ (API 26+).
2. If Google Play Protect prompts on sideload, tap **More details → Install anyway**.
3. Open Seam and grant only the permissions you want to use (you can skip onboarding and enable features later in **Settings → Permissions**).

### Optional Host Tools (USB Mode & Screen Mirroring)

To use **USB Cable** mode (`adb reverse`) and **Screen Mirroring** (`scrcpy` v3.0+ recommended for App Streaming), install `adb` and `scrcpy`:

#### Arch / CachyOS
```bash
sudo pacman -S android-tools scrcpy
```

#### Ubuntu / Debian
```bash
sudo apt install adb scrcpy
```

#### Fedora
```bash
sudo dnf install android-tools scrcpy
```

### Quick Start (3 Steps)

1. **Launch Seam Desktop** on Linux and open **Pairing & Connection** to reveal the QR code.
2. **Open Seam on Android**, go to the **Pair** tab, and tap **Open QR Scanner** (or select your PC from **Nearby Desktops**).
3. **Scan the QR code** — Wi-Fi, USB, and Bluetooth credentials are paired automatically.

---

## Troubleshooting & FAQ

<details>
<summary><strong>Wi-Fi pairing or file transfers fail to connect (Firewall / Port 51820)</strong></summary>

Seam listens on TCP port **`51820`** for both WebSocket sync and HTTP file streaming, plus UDP `5353` for mDNS discovery. Allow TCP `51820` on your local network:

```bash
# UFW (Ubuntu / Debian)
sudo ufw allow 51820/tcp

# firewalld (Fedora)
sudo firewall-cmd --add-port=51820/tcp --permanent && sudo firewall-cmd --reload
```

</details>

<details>
<summary><strong>Android disconnects in the background when the screen turns off</strong></summary>

Enable **Unrestricted Battery** in **Settings → Permissions** on Android so your OEM battery optimizer does not suspend Seam's background sync service while idle.

</details>

<details>
<summary><strong>Screen mirroring or USB mode does not detect my phone</strong></summary>

1. Enable **Developer Options → USB Debugging** on your Android phone.
2. Plug in the USB cable and accept the *"Allow USB debugging?"* prompt on the phone screen.
3. Verify `adb` and `scrcpy` are installed on your Linux system (`adb devices`).

</details>

<details>
<summary><strong>Android 13+ says "For your security, this setting is currently unavailable"</strong></summary>

See the [Android 13+ Restricted Settings](#android-permissions--trust-guide) guide above: **App Info → ⋮ menu → Allow restricted settings**.

</details>

<details>
<summary><strong>Blank window on Wayland + NVIDIA</strong></summary>

Seam automatically sets `WEBKIT_DISABLE_DMABUF_RENDERER=1` when it detects Wayland with an active NVIDIA driver. If you still see rendering issues on an edge-case compositor/GPU setup, launch with:

```bash
WEBKIT_DISABLE_DMABUF_RENDERER=1 ./Seam_*.AppImage
# or if installed system-wide:
WEBKIT_DISABLE_DMABUF_RENDERER=1 seam
```

</details>

---

## Building from Source

### Prerequisites

- **Desktop:** Rust toolchain (`stable`), Node.js LTS + `npm`, and Linux Tauri v2 system libraries (`libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libgtk-layer-shell-dev`, `libdbus-1-dev`, `libasound2-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `libssl-dev`, `libxdo-dev`, `patchelf`, `rpm`).
- **Android:** JDK 17 and Android SDK (API 35).

### Desktop

```bash
cd desktop
npm install

# Run in development mode
npm run tauri dev

# Verify frontend & Rust checks
npm run build
cd src-tauri && cargo check && cargo test

# Build Linux packages (.AppImage, .deb, .rpm)
cd ..
npm run tauri build -- --bundles deb,rpm,appimage
```

### Android

```bash
cd android

# Run unit tests & debug APK
./gradlew assembleDebug testDebugUnitTest

# Build release APK (uses KEYSTORE_PATH env vars if set, or debug signing fallback)
./gradlew assembleRelease
```

---

## Roadmap

### Completed
- [x] Real-time notification mirroring, inline Direct Reply, and English/Persian Auto-OTP extraction
- [x] Native Linux audio cues (`pw-play` / `paplay` / `canberra-gtk-play`) & Wayland Layer Shell toast overlay
- [x] Bidirectional clipboard sync, Android Share Sheet (`Copy to PC` / `Send to PC`), and Quick Settings tile
- [x] High-speed HTTP/1.1 chunked file transfers on port `51820`
- [x] Dual-SIM call controls, call log, contacts browser, and real-time SMS sync
- [x] Screen mirroring & virtual-display app streaming via `adb` + `scrcpy`
- [x] Multi-transport auto-switching (USB `adb reverse`, Wi-Fi LAN, Bluetooth Classic RFCOMM)
- [x] Dark / Light / System themes and full English + Persian (`fa`) RTL localization

### Upcoming
- [ ] Optional TLS / encrypted LAN transport (`wss://` & `https://`)
- [ ] Windows desktop builds & installer (`.msi` / `.exe`)
- [ ] Arch Linux AUR package (`seam-bin`)
- [ ] Media playback remote controls & battery/network telemetry charts

---

## Contributing

Contributions are welcome! Whether it's a bug report, feature suggestion, translation improvement, or pull request:

1. Check existing issues or open a new issue describing what you'd like to fix or add.
2. Fork the repository, create a feature branch, and run the Desktop/Android checks before opening a PR.

---

### Acknowledgments
Developed with AI-assisted coding and architecture support from **Google Gemini** and **Google Antigravity**.

---
## License

Seam is open-source software licensed under the [MIT License](./LICENSE).

Built with [Tauri](https://tauri.app/), [Rust](https://www.rust-lang.org/), [Jetpack Compose](https://developer.android.com/compose), and [scrcpy](https://github.com/Genymobile/scrcpy).
