# Seam

> Fast, local-first Linux-to-Android companion — notifications, Auto-OTP, calls, SMS, high-speed file transfer, clipboard sync, and screen mirroring over Wi-Fi, USB, or Bluetooth.

Built with **Rust + Tauri v2 + React/TypeScript** on Linux and **Kotlin + Jetpack Compose** on Android, with a shared local protocol (`docs/PROTOCOL.md`) and zero cloud dependencies.

---

## Features

- **Notifications & Smart Auto-OTP** — Real-time floating toast popups on desktop (Wayland Layer Shell on KDE/Hyprland/Sway, top-right fallback on GNOME/X11) with inline **Direct Reply**, **Dismiss Sync**, and automatic **English & Persian (`۰-۹`) OTP extraction** with 1-click copy.
- **Live Call Controls & Call Log** — Incoming/active caller overlay with **Answer**, **Reject**, **End**, and **Silence Ringer**, plus recent call history and click-to-dial.
- **Contacts & Full SMS Sync** — Browse phone contacts, read multi-SIM SMS threads, and send long/Persian SMS messages directly from your desktop.
- **High-Speed Bidirectional File Transfer** — Chunked HTTP/1.1 streaming multiplexed on port `51820` with desktop drag-and-drop and Android Share Sheet (`Send to PC`).
- **Screen Mirroring & App Streaming** — Powered by `adb` + `scrcpy` v3+ with 1-click Wireless ADB, virtual-display single-app streaming, and hardware remote controls.
- **Clipboard Sync & Android Share Sheet** — Opt-in clipboard toast notifications from Android (`Copy` / `Dismiss`), instant `Copy to PC` from Android's Share Sheet & text selection menu, and a Quick Settings tile.
- **Multi-Transport Auto-Switching** — Seamlessly connects over **Wi-Fi** (mDNS `_seam._tcp.local.`), **USB Cable** (`adb reverse` auto-bridge), or **Bluetooth Classic RFCOMM/SPP** with a single QR scan.
- **Themes & Languages** — Cohesive **Dark**, **Light**, and **System** themes, plus full **English** and **Persian (`fa`) RTL** localization with bundled Vazirmatn typography.

---

## Installation

Download the latest release assets from [GitHub Releases](../../releases):

### Linux (`.AppImage`, `.deb`, `.rpm`)

- **Debian / Ubuntu (`.deb`):**
  ```bash
  sudo apt install ./Seam_*.deb
  ```
- **Fedora / RHEL / openSUSE (`.rpm`):**
  ```bash
  sudo dnf install ./Seam-*.rpm
  ```
- **Universal Linux (`.AppImage`):**
  ```bash
  chmod +x Seam_*.AppImage
  ./Seam_*.AppImage
  ```

#### Optional Tools for Screen Mirroring & USB Bridge
Install `adb` and `scrcpy` (v3.0+ recommended for App Streaming) on your distro:
- **Ubuntu / Debian:** `sudo apt install adb scrcpy`
- **Fedora:** `sudo dnf install android-tools scrcpy`
- **Arch Linux:** `sudo pacman -S android-tools scrcpy`

#### Firewall Note
If you have a firewall enabled (`ufw` or `firewalld`), allow TCP port **`51820`** on your local network for Wi-Fi pairing, WebSocket sync, and file transfers:
```bash
# UFW (Ubuntu / Debian)
sudo ufw allow 51820/tcp

# firewalld (Fedora)
sudo firewall-cmd --add-port=51820/tcp --permanent && sudo firewall-cmd --reload
```

### Android (`.apk`)
1. Download `Seam-v*-android.apk` from Releases and install it on Android 8.0+ (API 26+).
2. Complete the permission checklist (Notification Access, Calls, Contacts, SMS, Bluetooth/Camera as needed).
3. Open **Pair** and scan the QR code shown in Seam Desktop.

---

## Troubleshooting

- **Blank / Black Window on Wayland + NVIDIA:** Seam automatically sets `WEBKIT_DISABLE_DMABUF_RENDERER=1` on startup when it detects Wayland with an active NVIDIA driver. For edge-case GPU/compositor setups, you can also launch with:
  ```bash
  WEBKIT_DISABLE_DMABUF_RENDERER=1 seam
  ```
- **Wayland Taskbar Icon in Dev Mode:** Run `./desktop/scripts/install-linux-icon.sh` once to register the Seam desktop entry and icon in `~/.local/share`.

---

## Local Development

### Repository Layout
- [`/docs/PROTOCOL.md`](./docs/PROTOCOL.md) — Shared WebSocket JSON, HTTP streaming, mDNS (`_seam._tcp.local.`), and Bluetooth SPP protocol specification.
- [`/desktop`](./desktop) — Tauri v2 desktop app (Rust backend + React/TypeScript frontend).
- [`/android`](./android) — Native Android client (Kotlin + Jetpack Compose).

### Build Desktop
```bash
cd desktop
npm install
npm run build
cd src-tauri && cargo check && cargo test
# Or build bundles:
npm run tauri build
```

### Build Android
```bash
cd android
./gradlew assembleDebug testDebugUnitTest
# Release APK (uses KEYSTORE_PATH env vars if set, or debug signing fallback):
./gradlew assembleRelease
```

---

## License

Released under the [MIT License](./LICENSE).
