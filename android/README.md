# Seam — Android Client

Native Kotlin + Jetpack Compose Android client (`minSdk 26`, `targetSdk 35`) matching [`../docs/PROTOCOL.md`](../docs/PROTOCOL.md) v1 and the dark obsidian design system of [`../desktop`](../desktop).

## Features (Phase 1 — Step 2)

- **QR Pairing & mDNS Discovery:** CameraX + ML Kit QR scanner (`QrScannerCard`) and `NsdManager` `_seam._tcp.` discovery (`MdnsDiscoveryManager`), plus manual Host/Port/Token entry.
- **Persistent Background Link (`SeamService`):** Android 14/15 `specialUse` foreground service managing an OkHttp WebSocket session (`SeamEngine`) with constant-time token auth, exponential backoff reconnect, JSON heartbeat RTT, battery/Wi-Fi telemetry, and quick notification actions (**Send Clipboard** & **Disconnect**).
- **Notification Sync & Inline Replies (`PulseNotificationListener`):** Mirrors phone notifications (supporting `MessagingStyle`, Persian/Arabic BiDi text, and app icon thumbnails), caches `RemoteInput` reply intents for desktop replies, and syncs dismissals.
- **Bidirectional Clipboard (`ClipboardSyncManager`, `ClipboardSendActivity`, `PulseClipboardTileService`):** Loop-safe hash deduplication, foreground listener, ongoing notification action, and Quick Settings Tile using a zero-UI focus trampoline for Android 10–15+ background clipboard access.

## Build & Test

```bash
cd /home/amin/Seam/android
./gradlew assembleDebug testDebugUnitTest
```

Debug APK output: `app/build/outputs/apk/debug/app-debug.apk`.
