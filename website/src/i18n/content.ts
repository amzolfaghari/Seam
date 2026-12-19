export type Lang = "en" | "fa";

export type PermissionTier = "required" | "recommended" | "optional";

export interface PermissionEntry {
  id: string;
  tier: PermissionTier;
  feature: string;
  permissions: string[];
  why: string;
  ifSkipped: string;
}

export interface TransportDemoOption {
  id: "usb" | "wifi" | "bluetooth";
  label: string;
  badge: string;
  endpoint: string;
  latency: string;
  throughput: string;
  summary: string;
  protocolNote: string;
}

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
  commands?: Array<{ label: string; code: string }>;
}

export interface SiteContent {
  meta: {
    langLabel: string;
    switchLabel: string;
    copy: string;
    copied: string;
  };
  nav: {
    features: string;
    download: string;
    trust: string;
    quickstart: string;
    faq: string;
    downloadCta: string;
    githubLabel: string;
    menuOpen: string;
    menuClose: string;
  };
  hero: {
    badgeSuffix: string;
    titleStart: string;
    titleAccent: string;
    titleEnd: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    archNote: string;
    tabs: {
      banner: string;
      dark: string;
      light: string;
      android: string;
    };
    statusPill: string;
    statusTransport: string;
    windowLabel: string;
  };
  philosophy: {
    items: Array<{
      metric: string;
      title: string;
      description: string;
    }>;
  };
  bento: {
    eyebrow: string;
    title: string;
    subtitle: string;
    toastCard: {
      tag: string;
      title: string;
      description: string;
      appBadge: string;
      sender: string;
      timeLabel: string;
      bodyText: string;
      otpCode: string;
      copyOtpBtn: string;
      otpCopiedBtn: string;
      replyBtn: string;
      dismissBtn: string;
      replyPlaceholder: string;
      sendBtn: string;
      sentBadge: string;
      dismissedState: string;
      resetDemo: string;
      autoCopyHint: string;
    };
    transportCard: {
      tag: string;
      title: string;
      description: string;
      endpointLabel: string;
      latencyLabel: string;
      profileLabel: string;
      options: TransportDemoOption[];
    };
    filesCard: {
      tag: string;
      title: string;
      description: string;
      fileName: string;
      fileMeta: string;
      speedLabel: string;
      protocolBadge: string;
      openFile: string;
      openFolder: string;
    };
    callsSmsCard: {
      tag: string;
      title: string;
      description: string;
      callerName: string;
      callerSub: string;
      sim1: string;
      sim2: string;
      answer: string;
      silence: string;
      reject: string;
      smsPreview: string;
    };
    mirrorCard: {
      tag: string;
      title: string;
      description: string;
      badges: string[];
      commandPreview: string;
    };
    clipboardCard: {
      tag: string;
      title: string;
      description: string;
      sampleEn: string;
      sampleFa: string;
      optInBadge: string;
      copyBtn: string;
    };
  };
  downloads: {
    eyebrow: string;
    title: string;
    subtitle: string;
    releaseBadge: string;
    publishedPrefix: string;
    allReleasesLink: string;
    linux: {
      title: string;
      subtitle: string;
      recommended: string;
      appimageDesc: string;
      appimageQuickRunLabel: string;
      gearLeverTip: string;
      debDesc: string;
      rpmDesc: string;
      downloadBtn: string;
      fallbackNote: string;
    };
    android: {
      title: string;
      subtitle: string;
      badge: string;
      apkDesc: string;
      downloadApkBtn: string;
      sideloadTitle: string;
      sideloadNote: string;
      verifyLinkText: string;
      requirements: string[];
    };
    hostTools: {
      title: string;
      subtitle: string;
      distros: Array<{
        id: string;
        label: string;
        command: string;
      }>;
    };
  };
  quickstart: {
    eyebrow: string;
    title: string;
    subtitle: string;
    steps: Array<{
      step: string;
      title: string;
      description: string;
      detail: string;
    }>;
  };
  trust: {
    eyebrow: string;
    title: string;
    subtitle: string;
    securityCards: Array<{
      title: string;
      description: string;
    }>;
    publicWifiNotice: {
      badge: string;
      title: string;
      description: string;
    };
    permissions: {
      title: string;
      subtitle: string;
      filters: {
        all: string;
        required: string;
        recommended: string;
        optional: string;
      };
      tierLabels: Record<PermissionTier, string>;
      colFeature: string;
      colPermissions: string;
      colWhy: string;
      ifSkippedPrefix: string;
      items: PermissionEntry[];
    };
    restrictedSettings: {
      badge: string;
      title: string;
      subtitle: string;
      steps: Array<{
        num: string;
        title: string;
        detail: string;
      }>;
    };
    verifiable: {
      title: string;
      description: string;
      ctaWorkflow: string;
      ctaProtocol: string;
    };
  };
  faq: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: FaqEntry[];
    roadmap: {
      eyebrow: string;
      title: string;
      subtitle: string;
      shippedTitle: string;
      upcomingTitle: string;
      shipped: string[];
      upcoming: string[];
    };
  };
  footer: {
    tagline: string;
    builtBy: string;
    license: string;
    links: {
      repo: string;
      releases: string;
      protocol: string;
      issues: string;
      readmeEn: string;
      readmeFa: string;
    };
  };
}

export const SITE_CONTENT: Record<Lang, SiteContent> = {
  en: {
    meta: {
      langLabel: "EN",
      switchLabel: "فارسی",
      copy: "Copy",
      copied: "Copied",
    },
    nav: {
      features: "Features",
      download: "Download",
      trust: "Privacy & Permissions",
      quickstart: "Quick Start",
      faq: "FAQ",
      downloadCta: "Download",
      githubLabel: "GitHub",
      menuOpen: "Open navigation menu",
      menuClose: "Close navigation menu",
    },
    hero: {
      badgeSuffix: "Released · Open Source MIT",
      titleStart: "Your Android phone,",
      titleAccent: "natively woven",
      titleEnd: "into your Linux desktop.",
      subtitle:
        "A fast, local-first desktop-to-Android companion built with Rust, Tauri, and Jetpack Compose. Mirror notifications, grab OTPs, stream gigabyte files, manage calls & Dual-SIM SMS, and control your screen — with zero cloud servers and zero accounts.",
      primaryCta: "Download Seam",
      secondaryCta: "View on GitHub",
      archNote: "Linux (.AppImage · .deb · .rpm) + Android 8.0+ (.apk)",
      tabs: {
        banner: "Showcase",
        dark: "Desktop Dark",
        light: "Desktop Light",
        android: "Android Companion",
      },
      statusPill: "127.0.0.1:51820 · Connected",
      statusTransport: "USB Cable",
      windowLabel: "seam — local session active",
    },
    philosophy: {
      items: [
        {
          metric: "0 Cloud Servers",
          title: "100% Local Network & Cable",
          description:
            "Every packet stays directly between your Linux PC and phone over USB loopback, local Wi-Fi, or Bluetooth RFCOMM.",
        },
        {
          metric: "0 Accounts",
          title: "Zero Telemetry or Trackers",
          description:
            "No sign-ups, no analytics SDKs, no crash uploaders. Pair once via an offline 256-bit local QR secret.",
        },
        {
          metric: "51820/tcp",
          title: "Single-Port Tokio Rust Core",
          description:
            "Multiplexes low-latency WebSocket JSON control frames and chunked HTTP/1.1 binary file streams on one port.",
        },
        {
          metric: "Native Stack",
          title: "Tauri v2 + Jetpack Compose",
          description:
            "Tiny memory footprint on Linux without Electron bloat, paired with a 100% native Kotlin Android companion.",
        },
      ],
    },
    bento: {
      eyebrow: "CAPABILITIES",
      title: "Engineered for daily flow, down to every packet.",
      subtitle:
        "Try the interactive controls below — every widget mirrors Seam's actual desktop and Android behavior.",
      toastCard: {
        tag: "INTERACTIVE PREVIEW · TOAST OVERLAY",
        title: "Live Notifications, Auto-OTP & Inline Direct Reply",
        description:
          "Incoming phone alerts appear on a crisp Wayland layer-shell or X11 overlay with native PipeWire/PulseAudio sound. Extract 4–8 digit verification codes in one click or reply directly without touching your phone.",
        appBadge: "Messages · Verification",
        sender: "Auth Gateway",
        timeLabel: "now",
        bodyText: "Your login verification code is 482910. Valid for 2 minutes.",
        otpCode: "482910",
        copyOtpBtn: "Copy OTP 482910",
        otpCopiedBtn: "OTP Copied",
        replyBtn: "Reply",
        dismissBtn: "Dismiss",
        replyPlaceholder: "Type an inline reply…",
        sendBtn: "Send",
        sentBadge: "Reply delivered to phone",
        dismissedState: "Toast dismissed cleanly across PC & Android.",
        resetDemo: "Replay incoming notification",
        autoCopyHint: "Optional Auto-Copy OTP writes codes straight to clipboard on arrival",
      },
      transportCard: {
        tag: "INTERACTIVE SWITCHER · MULTI-TRANSPORT",
        title: "Three local transports. Seamless automatic failover.",
        description:
          "Scan one QR code to bind Wi-Fi, USB, and Bluetooth together. In Auto mode, Seam picks the fastest link available.",
        endpointLabel: "Active Endpoint",
        latencyLabel: "Typical RTT",
        profileLabel: "Capabilities",
        options: [
          {
            id: "usb",
            label: "USB Cable",
            badge: "adb reverse · Loopback",
            endpoint: "ws://127.0.0.1:51820/ws",
            latency: "< 1 ms",
            throughput: "Full Sync + Wire-Speed Files + scrcpy",
            summary:
              "Background watcher automatically establishes adb reverse tcp:51820 when your phone is plugged in — zero Wi-Fi required.",
            protocolNote: "Recommended on untrusted public Wi-Fi networks",
          },
          {
            id: "wifi",
            label: "Wi-Fi LAN",
            badge: "mDNS · _seam._tcp.local.",
            endpoint: "ws://<lan-ip>:51820/ws",
            latency: "2–5 ms",
            throughput: "Full Wireless Sync + Chunked HTTP File Streams",
            summary:
              "Zero-config mDNS discovery finds your desktop automatically on home or office networks with sub-second reconnect.",
            protocolNote: "Multiplexed WebSocket + HTTP/1.1 on port 51820",
          },
          {
            id: "bluetooth",
            label: "Bluetooth",
            badge: "RFCOMM / SPP",
            endpoint: "UUID 8f3c6a10-…-50756c73654c",
            latency: "12–25 ms",
            throughput: "Notifications, OTP, Calls, SMS & Clipboard",
            summary:
              "True offline fallback over BlueZ RFCOMM sockets when neither a Wi-Fi router nor a USB cable is nearby.",
            protocolNote: "Pauses heavy file streaming until Wi-Fi or USB resumes",
          },
        ],
      },
      filesCard: {
        tag: "HTTP/1.1 CHUNKED STREAMING",
        title: "Multi-gigabyte file transfers, zero RAM bloat",
        description:
          "Drag & drop on desktop or share from Android's system Share Sheet (“Send to PC”). Files stream directly to disk via temporary .part files with atomic rename, live speed/ETA, and 1-click Open File / Folder.",
        fileName: "pixel-9-pro-capture-4k.mp4",
        fileMeta: "1.42 GB · ~/Downloads/Seam",
        speedLabel: "64.8 MB/s · USB",
        protocolBadge: "PUT /api/files/upload",
        openFile: "Open File",
        openFolder: "Open Folder",
      },
      callsSmsCard: {
        tag: "TELEPHONY & DUAL-SIM",
        title: "Live Call Overlay, Contacts & Dual-SIM SMS",
        description:
          "See incoming caller ID photos immediately on your PC: Answer, Reject, or Silence the phone ringer with automatic volume restore. Browse contacts and send multipart or Persian RTL SMS from SIM 1 or SIM 2.",
        callerName: "Sara Mohammadi",
        callerSub: "Incoming Call · Mobile",
        sim1: "SIM 1 · Primary",
        sim2: "SIM 2 · Work",
        answer: "Answer",
        silence: "Silence",
        reject: "Decline",
        smsPreview: "On my way — landing in 15 mins.",
      },
      mirrorCard: {
        tag: "SCRCPY v3.0+ ENGINE",
        title: "120 FPS Screen Mirroring & Single-App Streaming",
        description:
          "Integrated scrcpy process manager with 1-click USB-to-Wireless ADB switching, UHID multilingual keyboard input, screen-off control, and Android 11+ Virtual Display app streaming.",
        badges: ["120 FPS", "Wireless ADB", "UHID Keyboard", "Virtual Display"],
        commandPreview: "scrcpy --max-fps=120 --keyboard=uhid --turn-screen-off",
      },
      clipboardCard: {
        tag: "OPT-IN CLIPBOARD & BIDI",
        title: "Respectful Clipboard Sync & True RTL/LTR Polish",
        description:
          "Phone copies show a non-intrusive Copy toast instead of silently clobbering your PC clipboard. Push text instantly from Android's floating text menu (“Copy to PC”) or Quick Settings Tile, with full English + Persian BiDi rendering.",
        sampleEn: "ssh -i ~/.ssh/id_ed25519 dev@10.0.0.14",
        sampleFa: "جلسه طراحی ساعت ۱۷:۳۰ برگزار می‌شود",
        optInBadge: "Opt-in Copy Guard",
        copyBtn: "Copy to PC",
      },
    },
    downloads: {
      eyebrow: "DOWNLOAD CENTER",
      title: "Install Seam on Linux and Android.",
      subtitle:
        "Fetched live from GitHub Releases. Every binary is compiled directly from open-source commits via GitHub Actions.",
      releaseBadge: "Latest Release",
      publishedPrefix: "Published",
      allReleasesLink: "View release notes & SHA-256 checksums",
      linux: {
        title: "Seam for Linux Desktop",
        subtitle: "64-bit (x86_64) · Wayland & X11 · Dark & Light themes",
        recommended: "Recommended",
        appimageDesc:
          "Portable single-file bundle for Arch, CachyOS, Ubuntu, Fedora, openSUSE, and any modern distro.",
        appimageQuickRunLabel: "Make executable & run",
        gearLeverTip:
          "Tip: Use Gear Lever (Flatpak) or AppImageLauncher to integrate .AppImage files into your desktop app launcher in one click.",
        debDesc: "Debian, Ubuntu, Linux Mint, Pop!_OS (sudo apt install ./seam_*.deb)",
        rpmDesc: "Fedora, RHEL, openSUSE (sudo dnf install ./seam-*.rpm)",
        downloadBtn: "Download",
        fallbackNote: "Opens official GitHub Release assets",
      },
      android: {
        title: "Seam for Android",
        subtitle: "Android 8.0+ (API 26+) · V1 + V2 Signed Universal APK",
        badge: "Direct APK",
        apkDesc:
          "Native Kotlin & Jetpack Compose client with foreground service, Share Sheet targets, and Quick Settings Tile.",
        downloadApkBtn: "Download Android APK",
        sideloadTitle: "Google Play Protect & Sideloading Note",
        sideloadNote:
          "Seam is independent open-source software distributed directly via GitHub rather than the Play Store. On first install, if Play Protect shows an “Unrecognized app” prompt, tap More details → Install anyway.",
        verifyLinkText: "Inspect automated build workflow (.github/workflows/release.yml)",
        requirements: [
          "Android 8.0 Oreo or newer (Android 13–15 tested)",
          "Zero Google Play Services tracking dependencies",
          "Supports Wi-Fi LAN, USB ADB Reverse & Bluetooth Classic",
        ],
      },
      hostTools: {
        title: "Optional Linux Host Tools (USB Bridge & Screen Mirroring)",
        subtitle:
          "Wi-Fi and Bluetooth sync work out of the box. Install adb and scrcpy (v3.0+ recommended) to unlock zero-config USB cable tunneling and 120 FPS screen mirroring:",
        distros: [
          {
            id: "arch",
            label: "Arch / CachyOS",
            command: "sudo pacman -S android-tools scrcpy",
          },
          {
            id: "debian",
            label: "Ubuntu / Debian",
            command: "sudo apt update && sudo apt install adb scrcpy",
          },
          {
            id: "fedora",
            label: "Fedora",
            command: "sudo dnf install android-tools scrcpy",
          },
        ],
      },
    },
    quickstart: {
      eyebrow: "QUICK START",
      title: "Paired and syncing in under 30 seconds.",
      subtitle: "No accounts to register, no port-forwarding on your router, and no cloud relay.",
      steps: [
        {
          step: "01",
          title: "Launch Seam on Linux",
          description:
            "Open the desktop app. Seam starts its single-port listener on 51820/tcp, advertises _seam._tcp.local. via mDNS, and renders a local pairing QR code.",
          detail: "256-bit random token generated locally on your machine",
        },
        {
          step: "02",
          title: "Scan QR or Connect USB",
          description:
            "Open Seam on Android, switch to the Pair tab, and scan the QR code once — or simply plug in a USB cable with USB Debugging enabled.",
          detail: "One QR binds Wi-Fi, USB loopback, and Bluetooth together",
        },
        {
          step: "03",
          title: "Leave Transport on Auto",
          description:
            "Notifications, OTPs, files, clipboard, calls, and SMS stay in sync automatically, shifting cleanly between USB, Wi-Fi LAN, and Bluetooth.",
          detail: "Sub-second reconnect whenever your phone wakes or returns home",
        },
      ],
    },
    trust: {
      eyebrow: "PRIVACY & PERMISSIONS TRUST CENTER",
      title: "Radical transparency on security and every Android permission.",
      subtitle:
        "A phone companion naturally touches sensitive OS APIs. Here is how Seam protects your data locally — and the exact purpose of every permission in AndroidManifest.xml.",
      securityCards: [
        {
          title: "256-Bit Local Token Handshake",
          description:
            "Every WebSocket session must authenticate within 10 seconds, and every HTTP /api/files/* stream validates Authorization: Bearer <token> using constant-time byte comparison.",
        },
        {
          title: "Hardened File Path Sanitization",
          description:
            "Incoming filenames strip directory components, .. segments, and control characters, writing into isolated .part files inside ~/Downloads/Seam before atomic rename.",
        },
        {
          title: "Zero Cloud & Zero Analytics",
          description:
            "No Firebase Analytics, no Sentry, no external servers. Disconnect your router from the WAN internet and Seam continues working at 100% speed.",
        },
      ],
      publicWifiNotice: {
        badge: "HONEST TRANSPORT NOTE",
        title: "Using Seam on untrusted public Wi-Fi?",
        description:
          "On local Wi-Fi, Seam currently uses token-authenticated ws:// and http:// over port 51820/tcp without TLS encryption (end-to-end TLS LAN encryption is on our roadmap). On shared café, airport, or hotel networks, plug in a cable and use USB Mode — traffic routes strictly through 127.0.0.1 loopback via adb reverse and never touches the airwaves.",
      },
      permissions: {
        title: "Interactive Android Permissions Explorer",
        subtitle:
          "Nothing is forced on cold start. Every feature-specific permission is modular and requested just-in-time — skip any feature you don't use.",
        filters: {
          all: "All (8)",
          required: "Required",
          recommended: "Recommended",
          optional: "Optional",
        },
        tierLabels: {
          required: "Required",
          recommended: "Recommended",
          optional: "Optional",
        },
        colFeature: "Feature",
        colPermissions: "Android Manifest Permissions",
        colWhy: "Why Seam Uses It & Fallback Behavior",
        ifSkippedPrefix: "If skipped:",
        items: [
          {
            id: "network",
            tier: "required",
            feature: "Local Network & mDNS Discovery",
            permissions: [
              "INTERNET",
              "ACCESS_NETWORK_STATE",
              "ACCESS_WIFI_STATE",
              "CHANGE_WIFI_MULTICAST_STATE",
            ],
            why: "Opens local WebSocket/HTTP connections to your PC on port 51820/tcp and listens for _seam._tcp.local. mDNS broadcasts. Never connects to external internet servers.",
            ifSkipped: "Granted automatically at install time by Android (non-dangerous permissions).",
          },
          {
            id: "fgs",
            tier: "recommended",
            feature: "Persistent Link & Transfer Progress",
            permissions: [
              "FOREGROUND_SERVICE",
              "FOREGROUND_SERVICE_SPECIAL_USE",
              "POST_NOTIFICATIONS",
            ],
            why: "Keeps the companion connection alive when Seam is in the background and displays quiet connection status plus live file transfer progress bars.",
            ifSkipped: "You can still sync while Seam is open onscreen, without status-bar transfer alerts.",
          },
          {
            id: "battery",
            tier: "optional",
            feature: "Unrestricted Background Reliability",
            permissions: ["REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"],
            why: "Prevents aggressive OEM battery savers from suspending background WebSocket/Bluetooth sockets minutes after your screen turns off.",
            ifSkipped: "Sync works normally while active, though OEMs may pause background reconnects during deep sleep.",
          },
          {
            id: "notif_listener",
            tier: "optional",
            feature: "Notification Mirroring & Direct Reply",
            permissions: ["BIND_NOTIFICATION_LISTENER_SERVICE"],
            why: "Reads incoming status-bar notifications (with per-app filtering in Seam Settings) to mirror them to your desktop and execute inline Direct Replies or dismissals.",
            ifSkipped: "File transfers, clipboard sync, screen mirroring, calls, and SMS still work normally.",
          },
          {
            id: "camera",
            tier: "optional",
            feature: "QR Code Pairing Scanner",
            permissions: ["CAMERA"],
            why: "Used strictly inside the Pair tab's on-device CameraX/MLKit viewfinder to scan your desktop pairing QR code.",
            ifSkipped: "Pair anytime using mDNS auto-discovery, USB cable, or manual IP + token entry.",
          },
          {
            id: "bluetooth",
            tier: "optional",
            feature: "Bluetooth Classic RFCOMM Link",
            permissions: [
              "BLUETOOTH_CONNECT",
              "BLUETOOTH_SCAN (neverForLocation)",
              "BLUETOOTH (API ≤ 30)",
            ],
            why: "Connects directly to your bonded Linux PC over RFCOMM/SPP when no Wi-Fi or USB cable is available. Flagged with neverForLocation so Android guarantees it cannot infer physical location.",
            ifSkipped: "Wi-Fi LAN and USB Auto-Bridge continue working at full speed.",
          },
          {
            id: "calls",
            tier: "optional",
            feature: "Live Call Controls, History & Contacts",
            permissions: [
              "READ_PHONE_STATE",
              "ANSWER_PHONE_CALLS",
              "CALL_PHONE",
              "READ_CALL_LOG",
              "READ_CONTACTS",
            ],
            why: "Powers the desktop incoming call overlay (caller name/photo, Answer, Reject, Silence Ringer), call log history, and contact lookup. Audio always stays natively on your phone.",
            ifSkipped: "Calls ring normally on your phone without desktop call popups or contact lists.",
          },
          {
            id: "sms",
            tier: "optional",
            feature: "Dual-SIM SMS Sync & Desktop Messaging",
            permissions: ["READ_SMS", "SEND_SMS", "RECEIVE_SMS"],
            why: "Loads SMS conversation threads, forwards new incoming texts in real time, and sends replies from your chosen SIM slot.",
            ifSkipped: "The desktop Messages tab displays a clean permission hint while all other tabs work.",
          },
        ],
      },
      restrictedSettings: {
        badge: "ANDROID 13 / 14 / 15+ SIDELOAD GUIDE",
        title: "Unlocking “Restricted Settings” for Notification Mirroring",
        subtitle:
          "On Android 13 and newer, sideloaded `.apk` files have Notification Access greyed out by default (“For your security, this setting is currently unavailable”). Unlock it once in 10 seconds:",
        steps: [
          {
            num: "1",
            title: "Open App Info for Seam",
            detail: "On your phone, go to Android Settings → Apps → Seam.",
          },
          {
            num: "2",
            title: "Allow Restricted Settings",
            detail:
              "Tap the ⋮ three-dot menu in the top-right corner, tap Allow restricted settings, and confirm with your PIN or fingerprint.",
          },
          {
            num: "3",
            title: "Enable Notification Access",
            detail:
              "Return to Seam → Settings → Permissions (or Android Settings → Notification access) and toggle Seam ON.",
          },
        ],
      },
      verifiable: {
        title: "100% Verifiable Open-Source Pipeline",
        description:
          "Don't take our word for it. Audit the complete protocol spec and inspect the exact GitHub Actions workflow that compiles every Linux package and signed Android APK.",
        ctaWorkflow: "Inspect release.yml on GitHub",
        ctaProtocol: "Read docs/PROTOCOL.md",
      },
    },
    faq: {
      eyebrow: "TROUBLESHOOTING & FAQ",
      title: "Built for real Linux setups — Wayland, firewalls, and OEM ROMs.",
      subtitle:
        "Quick answers and copy-ready commands for common desktop and Android configurations.",
      items: [
        {
          id: "firewall",
          question: "My phone can't discover or connect to my Linux PC over Wi-Fi.",
          answer:
            "Ensure both devices are on the same LAN subnet (client isolation disabled on router) and open port 51820/tcp (Seam WebSocket + HTTP file stream) plus 5353/udp (mDNS auto-discovery) in your Linux firewall:",
          commands: [
            {
              label: "UFW (Ubuntu / Debian / Mint)",
              code: "sudo ufw allow 51820/tcp && sudo ufw allow 5353/udp",
            },
            {
              label: "firewalld (Fedora / RHEL / openSUSE)",
              code: "sudo firewall-cmd --permanent --add-port=51820/tcp --add-service=mdns && sudo firewall-cmd --reload",
            },
          ],
        },
        {
          id: "battery",
          question: "Why does background sync pause after my phone screen has been off for a while?",
          answer:
            "OEM Android skins (Xiaomi HyperOS, Samsung One UI, Honor, OnePlus) aggressively throttle background sockets unless battery optimization is disabled. In Seam on Android, open Settings → Permissions and grant Unrestricted Battery (or set Android Settings → Apps → Seam → Battery → Unrestricted).",
        },
        {
          id: "usb_scrcpy",
          question: "How do I enable USB Auto-Bridge and scrcpy Screen Mirroring?",
          answer:
            "On Android, enable Developer Options (tap Build Number 7 times) and turn on USB Debugging. Install adb and scrcpy on Linux, plug in your USB cable, and tap “Always allow from this computer” on the phone prompt. Seam's background watcher will automatically run adb reverse tcp:51820 tcp:51820 within 3 seconds. Installing scrcpy v3.0+ also unlocks Virtual Display single-app streaming on Android 11+.",
        },
        {
          id: "wayland_nvidia",
          question: "What if I see a blank window on Wayland with an NVIDIA GPU?",
          answer:
            "Seam v0.1.1+ automatically detects Wayland + NVIDIA drivers before GTK initialization and sets WEBKIT_DISABLE_DMABUF_RENDERER=1 for you. On unusual hybrid-GPU setups where WebKitGTK still misbehaves, launch with the explicit environment variable:",
          commands: [
            {
              label: "Explicit WebKitGTK DMA-BUF override",
              code: "WEBKIT_DISABLE_DMABUF_RENDERER=1 ./Seam_*.AppImage",
            },
          ],
        },
        {
          id: "gnome_wayland",
          question: "Do floating notification toasts work on GNOME Wayland as well as KDE / Hyprland?",
          answer:
            "Yes. On compositors supporting wlr-layer-shell (KDE Plasma Wayland, Hyprland, Sway), Seam anchors toast-overlay natively via gtk-layer-shell. On GNOME Wayland and X11, Seam automatically detects that layer-shell is unavailable and gracefully falls back to a frameless, always-on-top overlay window in the top-right corner.",
        },
      ],
      roadmap: {
        eyebrow: "ROADMAP",
        title: "Where Seam is today — and what's shipping next.",
        subtitle: "Focused, native improvements without bloating the core.",
        shippedTitle: "Shipped in v0.1.x",
        upcomingTitle: "Upcoming Milestones",
        shipped: [
          "Wi-Fi mDNS, USB Auto-Bridge (adb reverse) & Bluetooth RFCOMM",
          "Wayland layer-shell toasts, Direct Reply, Auto-OTP & native audio",
          "Chunked HTTP/1.1 bidirectional file streaming + Android Share Sheet",
          "Live Call overlay, Contacts, Dual-SIM SMS & scrcpy v3.0+ manager",
          "Dark & Light themes + full English / Persian (RTL) parity",
        ],
        upcoming: [
          "Optional TLS / encrypted LAN transport with pinned certificate fingerprint",
          "Native Windows 10/11 desktop builds (.msi / .exe)",
          "Arch Linux AUR package (seam-bin) & Flatpak manifest",
          "Bidirectional MPRIS / Android media playback & volume controls",
        ],
      },
    },
    footer: {
      tagline: "Fast, local-first desktop companion for Android. Zero cloud, zero telemetry.",
      builtBy: "Crafted by Amin Zolfaghari (@amzolfaghari)",
      license: "Released under the MIT License",
      links: {
        repo: "GitHub Repository",
        releases: "Latest Release",
        protocol: "Protocol Spec",
        issues: "Report an Issue",
        readmeEn: "English Docs",
        readmeFa: "مستندات فارسی",
      },
    },
  },

  fa: {
    meta: {
      langLabel: "فارسی",
      switchLabel: "EN",
      copy: "کپی",
      copied: "کپی شد",
    },
    nav: {
      features: "امکانات",
      download: "دانلود",
      trust: "حریم خصوصی و دسترسی‌ها",
      quickstart: "شروع سریع",
      faq: "پرسش‌های متداول",
      downloadCta: "دانلود",
      githubLabel: "گیت‌هاب",
      menuOpen: "باز کردن منوی ناوبری",
      menuClose: "بستن منوی ناوبری",
    },
    hero: {
      badgeSuffix: "منتشر شد · متن‌باز MIT",
      titleStart: "گوشی اندروید شما،",
      titleAccent: "یکپارچه و بومی",
      titleEnd: "در میزکار لینوکس.",
      subtitle:
        "همراه سریع و کاملاً محلیِ دسکتاپ و اندروید، ساخته‌شده با Rust، Tauri و Jetpack Compose. همگام‌سازی زنده اعلان‌ها، دریافت خودکار کدهای یک‌بارمصرف، انتقال فایل‌های حجیم، مدیریت تماس و پیامک دو سیم‌کارته و نمایش صفحه — بدون سرور ابری و بدون نیاز به حساب کاربری.",
      primaryCta: "دانلود Seam",
      secondaryCta: "مشاهده در گیت‌هاب",
      archNote: "لینوکس (.AppImage · .deb · .rpm) + اندروید ۸ به بالا (.apk)",
      tabs: {
        banner: "نمای کلی",
        dark: "دسکتاپ تیره",
        light: "دسکتاپ روشن",
        android: "اپلیکیشن اندروید",
      },
      statusPill: "127.0.0.1:51820 · متصل",
      statusTransport: "کابل USB",
      windowLabel: "seam — نشست محلی فعال",
    },
    philosophy: {
      items: [
        {
          metric: "۰ سرور ابری",
          title: "۱۰۰٪ روی شبکه محلی و کابل",
          description:
            "تمام بسته‌ها مستقیماً بین کامپیوتر لینوکس و گوشی شما از طریق حلقه USB، وای‌فای محلی یا بلوتوث RFCOMM جابه‌جا می‌شوند.",
        },
        {
          metric: "۰ حساب کاربری",
          title: "بدون تله‌متری و ردیاب تبلیغاتی",
          description:
            "بدون ثبت‌نام، بدون کیت‌های آنالیتیکس و بدون ارسال گزارش پنهان. تنها یک‌بار با کد QR و توکن محلی ۲۵۶ بیتی متصل شوید.",
        },
        {
          metric: "51820/tcp",
          title: "هسته تک‌پورت Rust و Tokio",
          description:
            "ترکیب هم‌زمان پیام‌های کنترلی WebSocket و استریم باینری فایل‌ها با HTTP/1.1 روی یک پورت واحد و کم‌تأخیر.",
        },
        {
          metric: "کاملاً بومی",
          title: "Tauri v2 + Jetpack Compose",
          description:
            "مصرف رم بسیار پایین در لینوکس بدون سنگینی Electron، در کنار اپلیکیشن اندروید کاملاً بومی با Kotlin.",
        },
      ],
    },
    bento: {
      eyebrow: "قابلیت‌های کلیدی",
      title: "طراحی‌شده برای جریان کار روزمره، با دقت در تک‌تک جزئیات.",
      subtitle:
        "ابزارک‌های تعاملی زیر را امتحان کنید — هر کارت دقیقاً رفتار واقعی Seam روی دسکتاپ و اندروید را شبیه‌سازی می‌کند.",
      toastCard: {
        tag: "پیش‌نمایش تعاملی · پنجره شناور اعلان",
        title: "اعلان‌های زنده، استخراج کد تایید (OTP) و پاسخ مستقیم",
        description:
          "اعلان‌های گوشی روی پنجره شناور بومی Wayland یا X11 همراه با صدای PipeWire/PulseAudio نمایش داده می‌شوند. کدهای ۴ تا ۸ رقمی بانکی و ورود را با یک کلیک کپی کنید یا همان‌جا پاسخ دهید.",
        appBadge: "پیامک · سامانه تایید هویت",
        sender: "درگاه ورود",
        timeLabel: "هم‌اکنون",
        bodyText: "کد تایید ورود شما: ۴۸۲۹۱۰ — این کد تا ۲ دقیقه معتبر است.",
        otpCode: "482910",
        copyOtpBtn: "کپی کد 482910",
        otpCopiedBtn: "کد کپی شد",
        replyBtn: "پاسخ سریع",
        dismissBtn: "بستن",
        replyPlaceholder: "پاسخ خود را بنویسید…",
        sendBtn: "ارسال",
        sentBadge: "پاسخ از طریق گوشی ارسال شد",
        dismissedState: "اعلان در دسکتاپ و گوشی بسته شد.",
        resetDemo: "پخش دوباره اعلان نمونه",
        autoCopyHint: "با فعال‌سازی Auto-Copy OTP، کدهای تایید به‌محض دریافت در کلیپ‌بورد کپی می‌شوند",
      },
      transportCard: {
        tag: "سوییچر تعاملی · اتصال چندمسیره",
        title: "سه مسیر ارتباطی محلی؛ جابه‌جایی هوشمند و خودکار.",
        description:
          "با یک‌بار اسکن QR، وای‌فای، کابل USB و بلوتوث هم‌زمان جفت می‌شوند. در حالت Auto، سریع‌ترین مسیر به‌صورت خودکار انتخاب می‌شود.",
        endpointLabel: "مسیر فعال",
        latencyLabel: "تأخیر معمول",
        profileLabel: "دامنه قابلیت‌ها",
        options: [
          {
            id: "usb",
            label: "کابل USB",
            badge: "adb reverse · Loopback",
            endpoint: "ws://127.0.0.1:51820/ws",
            latency: "< 1 ms",
            throughput: "همگام‌سازی کامل + انتقال فایل با سرعت کابل + scrcpy",
            summary:
              "سرویس پس‌زمینه به‌محض اتصال کابل، تونل adb reverse tcp:51820 را برقرار می‌کند — بدون نیاز به مودم یا وای‌فای.",
            protocolNote: "امن‌ترین گزینه برای شبکه‌های وای‌فای عمومی",
          },
          {
            id: "wifi",
            label: "وای‌فای محلی",
            badge: "mDNS · _seam._tcp.local.",
            endpoint: "ws://<lan-ip>:51820/ws",
            latency: "2–5 ms",
            throughput: "همگام‌سازی بی‌سیم کامل + استریم HTTP فایل‌های حجیم",
            summary:
              "کشف خودکار کامپیوتر در شبکه خانه یا محل کار از طریق mDNS و اتصال مجدد در کسری از ثانیه.",
            protocolNote: "ترکیب WebSocket و HTTP/1.1 روی پورت 51820",
          },
          {
            id: "bluetooth",
            label: "بلوتوث",
            badge: "RFCOMM / SPP",
            endpoint: "UUID 8f3c6a10-…-50756c73654c",
            latency: "12–25 ms",
            throughput: "اعلان‌ها، کد OTP، تماس، پیامک و کلیپ‌بورد",
            summary:
              "ارتباط مستقیم از طریق سوکت BlueZ RFCOMM زمانی که نه وای‌فای در دسترس است و نه کابل USB.",
            protocolNote: "انتقال فایل‌های حجیم را تا اتصال مجدد وای‌فای یا USB نگه می‌دارد",
          },
        ],
      },
      filesCard: {
        tag: "استریم باینری HTTP/1.1",
        title: "انتقال فایل‌های چندگیگابایتی بدون اشغال رم",
        description:
          "فایل‌ها را در دسکتاپ بکشید و رها کنید یا از منوی Share اندروید گزینه «Send to PC» را بزنید. نوشتن مستقیم روی دیسک با فایل موقت .part، نمایش سرعت و زمان باقی‌مانده و باز کردن فوری فایل یا پوشه.",
        fileName: "pixel-9-pro-capture-4k.mp4",
        fileMeta: "1.42 GB · ~/Downloads/Seam",
        speedLabel: "64.8 MB/s · USB",
        protocolBadge: "PUT /api/files/upload",
        openFile: "باز کردن فایل",
        openFolder: "نمایش در پوشه",
      },
      callsSmsCard: {
        tag: "تماس و پیامک دو سیم‌کارته",
        title: "پنجره تماس زنده، مخاطبین و پنل کامل پیامک",
        description:
          "مشاهده نام و تصویر تماس‌گیرنده روی دسکتاپ با امکان پاسخ، رد تماس یا بی‌صدا کردن زنگ گوشی (با بازگشت خودکار صدا پس از پایان زنگ). جستجوی مخاطبین و ارسال پیامک چندبخشی فارسی با انتخاب سیم‌کارت ۱ یا ۲.",
        callerName: "سارا محمدی",
        callerSub: "تماس ورودی · موبایل",
        sim1: "سیم‌کارت ۱ · اصلی",
        sim2: "سیم‌کارت ۲ · کاری",
        answer: "پاسخ",
        silence: "بی‌صدا",
        reject: "رد تماس",
        smsPreview: "تو راهم — حدود ۱۵ دقیقه دیگه می‌رسم.",
      },
      mirrorCard: {
        tag: "موتور SCRCPY نسخه ۳ به بالا",
        title: "نمایش ۱۲۰ فریم صفحه گوشی و اجرای مجزای برنامه‌ها",
        description:
          "مدیریت داخلی scrcpy با سوییچ تک‌کلیکی به ADB بی‌سیم، کیبورد چندزبانه UHID (تایپ روان فارسی)، خاموش نگه‌داشتن نمایشگر گوشی و استریم تک‌برنامه در نمایشگر مجازی اندروید ۱۱+.",
        badges: ["120 FPS", "Wireless ADB", "کیبورد UHID", "Virtual Display"],
        commandPreview: "scrcpy --max-fps=120 --keyboard=uhid --turn-screen-off",
      },
      clipboardCard: {
        tag: "کلیپ‌بورد هوشمند و پشتیبانی BiDi",
        title: "همگام‌سازی محترمانه کلیپ‌بورد و تراز دقیق فارسی/انگلیسی",
        description:
          "متن کپی‌شده در گوشی بدون بازنویسی ناخواسته کلیپ‌بورد کامپیوتر، ابتدا در یک اعلان سریع با دکمه کپی نمایش داده می‌شود. ارسال متن با کاشی Quick Settings یا منوی انتخاب متن («Copy to PC») و پشتیبانی کامل از تم تیره و روشن.",
        sampleEn: "ssh -i ~/.ssh/id_ed25519 dev@10.0.0.14",
        sampleFa: "جلسه بررسی محصول ساعت ۱۷:۳۰ برگزار می‌شود",
        optInBadge: "محافظ کلیپ‌بورد دسکتاپ",
        copyBtn: "کپی در کامپیوتر",
      },
    },
    downloads: {
      eyebrow: "مرکز دانلود",
      title: "نصب Seam روی لینوکس و اندروید.",
      subtitle:
        "لینک‌ها و حجم فایل‌ها به‌صورت زنده از GitHub Releases دریافت می‌شوند. تمامی باینری‌ها مستقیماً از سورس‌کد عمومی با GitHub Actions کامپایل شده‌اند.",
      releaseBadge: "آخرین نسخه رسمی",
      publishedPrefix: "تاریخ انتشار",
      allReleasesLink: "مشاهده یادداشت انتشار و هش‌های SHA-256",
      linux: {
        title: "نسخه دسکتاپ لینوکس",
        subtitle: "۶۴ بیتی (x86_64) · سازگار با Wayland و X11 · تم تیره و روشن",
        recommended: "پیشنهادی",
        appimageDesc:
          "فایل اجرایی مستقل و بدون نیاز به نصب برای Arch، CachyOS، Ubuntu، Fedora، openSUSE و سایر توزیع‌ها.",
        appimageQuickRunLabel: "اجازه‌ی اجرا و باز کردن سریع",
        gearLeverTip:
          "نکته: برای افزودن خودکار فایل AppImage به منوی برنامه‌های دسکتاپ و نمایش آیکون، می‌توانید از ابزار Gear Lever (در Flatpak) استفاده کنید.",
        debDesc: "مخصوص Ubuntu، Debian، Linux Mint و Pop!_OS (نصب با sudo apt install ./seam_*.deb)",
        rpmDesc: "مخصوص Fedora، RHEL و openSUSE (نصب با sudo dnf install ./seam-*.rpm)",
        downloadBtn: "دانلود",
        fallbackNote: "هدایت به صفحه رسمی انتشار در گیت‌هاب",
      },
      android: {
        title: "نسخه همراه اندروید",
        subtitle: "اندروید ۸.۰ به بالا (API 26+) · امضاشده با V1 + V2",
        badge: "فایل APK مستقیم",
        apkDesc:
          "اپلیکیشن بومی Kotlin و Jetpack Compose همراه با سرویس پس‌زمینه، گزینه ارسال در Share Sheet و کاشی تنظیمات سریع.",
        downloadApkBtn: "دانلود فایل APK اندروید",
        sideloadTitle: "نکته نصب مستقیم (Sideload) و Google Play Protect",
        sideloadNote:
          "Seam یک نرم‌افزار آزاد و مستقل است که مستقیماً در گیت‌هاب منتشر می‌شود. هنگام نصب اولیه، اگر پنجره Play Protect پیام «Unrecognized app» نمایش داد، روی More details و سپس Install anyway بزنید.",
        verifyLinkText: "بررسی اسکریپت ساخت خودکار در گیت‌هاب (release.yml)",
        requirements: [
          "قابل نصب روی اندروید ۸.۰ تا اندروید ۱۵",
          "بدون وابستگی به سرویس‌های ردیابی Google Play",
          "پشتیبانی هم‌زمان از وای‌فای محلی، کابل USB و بلوتوث کلاسیک",
        ],
      },
      hostTools: {
        title: "ابزارهای اختیاری میزبان لینوکس (اتصال USB و نمایش صفحه)",
        subtitle:
          "همگام‌سازی وای‌فای و بلوتوث بدون هیچ پیش‌نیازی کار می‌کند. برای فعال‌سازی تونل خودکار کابل USB و نمایش ۱۲۰ فریم صفحه گوشی، بسته‌های adb و scrcpy (ترجیحاً نسخه ۳ به بالا) را نصب کنید:",
        distros: [
          {
            id: "arch",
            label: "Arch / CachyOS",
            command: "sudo pacman -S android-tools scrcpy",
          },
          {
            id: "debian",
            label: "Ubuntu / Debian",
            command: "sudo apt update && sudo apt install adb scrcpy",
          },
          {
            id: "fedora",
            label: "Fedora",
            command: "sudo dnf install android-tools scrcpy",
          },
        ],
      },
    },
    quickstart: {
      eyebrow: "شروع سریع",
      title: "جفت‌سازی و همگام‌سازی در کمتر از ۳۰ ثانیه.",
      subtitle: "بدون ساخت اکانت، بدون تنظیمات مودم و بدون هیچ سرور واسطه‌ای.",
      steps: [
        {
          step: "۰۱",
          title: "اجرای Seam در لینوکس",
          description:
            "برنامه دسکتاپ را باز کنید. سرور محلی روی پورت 51820/tcp آماده می‌شود، سرویس _seam._tcp.local. را در شبکه اعلام می‌کند و کد QR جفت‌سازی را نمایش می‌دهد.",
          detail: "تولید توکن تصادفی ۲۵۶ بیتی کاملاً روی سیستم خودتان",
        },
        {
          step: "۰۲",
          title: "اسکن QR یا اتصال کابل USB",
          description:
            "در اپلیکیشن اندروید وارد تب اتصال (Pair) شوید و کد QR را اسکن کنید — یا کافی‌ست کابل USB را با فعال بودن USB Debugging متصل کنید.",
          detail: "یک‌بار اسکن QR، وای‌فای، کابل USB و بلوتوث را یکجا تنظیم می‌کند",
        },
        {
          step: "۰۳",
          title: "حالت اتصال روی Auto بماند",
          description:
            "اعلان‌ها، کدهای OTP، فایل‌ها، کلیپ‌بورد، تماس‌ها و پیامک‌ها به‌صورت زنده همگام می‌مانند و برنامه خودکار بین USB، وای‌فای و بلوتوث سوییچ می‌کند.",
          detail: "اتصال مجدد خودکار در کسری از ثانیه پس از بازگشت به شبکه",
        },
      ],
    },
    trust: {
      eyebrow: "مرکز شفافیت حریم خصوصی و دسترسی‌ها",
      title: "شفافیت کامل درباره امنیت شبکه و تک‌تک مجوزهای اندروید.",
      subtitle:
        "یک برنامه همراه گوشی طبیعتاً با بخش‌های حساس سیستم‌عامل سر و کار دارد. در ادامه معماری امنیتی Seam و دلیل دقیق هر مجوز ثبت‌شده در AndroidManifest.xml را می‌بینید.",
      securityCards: [
        {
          title: "احراز هویت با توکن ۲۵۶ بیتی",
          description:
            "هر نشست WebSocket باید ظرف ۱۰ ثانیه توکن معتبر ارائه دهد و تمامی مسیرهای HTTP انتقال فایل هدر Authorization: Bearer را با مقایسه زمان‌ثابت بررسی می‌کنند.",
        },
        {
          title: "ایمن‌سازی سخت‌گیرانه مسیر فایل‌ها",
          description:
            "نام فایل‌های دریافتی از هرگونه کاراکتر مسیر (.. و /) پاک‌سازی شده، ابتدا در فایل موقت .part داخل ~/Downloads/Seam ذخیره و پس از تکمیل، تغییر نام اتمیک می‌شوند.",
        },
        {
          title: "صفر درصد ابر، صفر درصد آنالیتیکس",
          description:
            "نه Firebase، نه Sentry و نه هیچ درخواست اینترنتی. حتی اگر کابل اینترنت مودم را جدا کنید، Seam با ۱۰۰٪ سرعت در شبکه داخلی کار می‌کند.",
        },
      ],
      publicWifiNotice: {
        badge: "توصیه شفاف امنیتی",
        title: "استفاده در وای‌فای عمومی (کافه، فرودگاه یا خوابگاه)؟",
        description:
          "در نسخه فعلی، ارتباط روی وای‌فای محلی با احراز هویت توکن بر بستر ws:// و http:// (پورت 51820/tcp) و بدون رمزنگاری TLS انجام می‌شود (افزودن TLS شبکه محلی در نقشه راه است). در شبکه‌های وای‌فای عمومی و غیرقابل‌اعتماد، گوشی را با کابل متصل کرده و روی حالت USB Cable قرار دهید تا ترافیک صرفاً از حلقه داخلی 127.0.0.1 عبور کند.",
      },
      permissions: {
        title: "مرورگر تعاملی مجوزهای اندروید",
        subtitle:
          "هیچ مجوز حساسی در بدو باز شدن برنامه به کاربر تحمیل نمی‌شود. هر قابلیت کاملاً ماژولار است و در صورت رد کردن هر مجوز، سایر بخش‌ها بدون مشکل کار می‌کنند.",
        filters: {
          all: "همه (۸)",
          required: "ضروری",
          recommended: "پیشنهادی",
          optional: "اختیاری",
        },
        tierLabels: {
          required: "ضروری",
          recommended: "پیشنهادی",
          optional: "اختیاری",
        },
        colFeature: "قابلیت",
        colPermissions: "مجوزهای AndroidManifest",
        colWhy: "کاربرد دقیق و رفتار برنامه در صورت عدم اعطا",
        ifSkippedPrefix: "در صورت رد کردن:",
        items: [
          {
            id: "network",
            tier: "required",
            feature: "شبکه محلی و کشف خودکار mDNS",
            permissions: [
              "INTERNET",
              "ACCESS_NETWORK_STATE",
              "ACCESS_WIFI_STATE",
              "CHANGE_WIFI_MULTICAST_STATE",
            ],
            why: "برقراری اتصال WebSocket و HTTP با کامپیوتر شما روی پورت 51820/tcp و دریافت بسته کشف خودکار _seam._tcp.local. در شبکه محلی؛ بدون هیچ ارتباطی با اینترنت خارج.",
            ifSkipped: "توسط اندروید به‌صورت خودکار هنگام نصب اعطا می‌شود (مجوز عادی و غیرحساس).",
          },
          {
            id: "fgs",
            tier: "recommended",
            feature: "پایداری اتصال پس‌زمینه و پیشرفت انتقال فایل",
            permissions: [
              "FOREGROUND_SERVICE",
              "FOREGROUND_SERVICE_SPECIAL_USE",
              "POST_NOTIFICATIONS",
            ],
            why: "فعال نگه‌داشتن لینک ارتباطی هنگام بسته بودن صفحه برنامه و نمایش وضعیت اتصال و نوار پیشرفت انتقال فایل‌ها در نوار اعلان.",
            ifSkipped: "همگام‌سازی هنگام باز بودن برنامه همچنان کار می‌کند، اما اعلان پیشرفت فایل نمایش داده نمی‌شود.",
          },
          {
            id: "battery",
            tier: "optional",
            feature: "مصرف باتری بدون محدودیت در پس‌زمینه",
            permissions: ["REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"],
            why: "جلوگیری از بسته شدن ناگهانی سوکت پس‌زمینه توسط مدیریت باتری سخت‌گیرانه رابط‌های کاربری سفارشی پس از خاموش شدن صفحه گوشی.",
            ifSkipped: "برنامه کار می‌کند اما ممکن است در حالت خواب عمیق گوشی، اتصال پس‌زمینه متوقف شود.",
          },
          {
            id: "notif_listener",
            tier: "optional",
            feature: "بازتاب اعلان‌ها و پاسخ مستقیم (Direct Reply)",
            permissions: ["BIND_NOTIFICATION_LISTENER_SERVICE"],
            why: "خواندن اعلان‌های ورودی نوار وضعیت (همراه با فیلتر انتخاب برنامه‌ها در تنظیمات Seam) برای نمایش روی دسکتاپ و ارسال پاسخ سریع.",
            ifSkipped: "انتقال فایل، کلیپ‌بورد، نمایش صفحه، تماس و پیامک بدون هیچ خللی کار می‌کنند.",
          },
          {
            id: "camera",
            tier: "optional",
            feature: "اسکنر کد QR جفت‌سازی",
            permissions: ["CAMERA"],
            why: "صرفاً داخل کادر اسکنر تب اتصال (CameraX/MLKit روی خود دستگاه) برای خواندن کد QR نمایش‌داده‌شده در دسکتاپ استفاده می‌شود.",
            ifSkipped: "می‌توانید از طریق کشف خودکار mDNS، کابل USB یا وارد کردن دستی IP و توکن متصل شوید.",
          },
          {
            id: "bluetooth",
            tier: "optional",
            feature: "ارتباط مستقیم بلوتوث کلاسیک (RFCOMM)",
            permissions: [
              "BLUETOOTH_CONNECT",
              "BLUETOOTH_SCAN (neverForLocation)",
              "BLUETOOTH (API ≤ 30)",
            ],
            why: "اتصال مستقیم به کامپیوتر جفت‌شده از طریق بلوتوث زمانی که وای‌فای یا کابل در دسترس نیست. پرچم neverForLocation تضمین می‌کند که امکان برداشت موقعیت مکانی وجود ندارد.",
            ifSkipped: "اتصال وای‌فای محلی و کابل USB با سرعت کامل کار می‌کنند.",
          },
          {
            id: "calls",
            tier: "optional",
            feature: "کنترل تماس زنده، تاریخچه تماس و مخاطبین",
            permissions: [
              "READ_PHONE_STATE",
              "ANSWER_PHONE_CALLS",
              "CALL_PHONE",
              "READ_CALL_LOG",
              "READ_CONTACTS",
            ],
            why: "نمایش پنجره تماس ورودی روی دسکتاپ (نام و عکس مخاطب، پاسخ، رد تماس، بی‌صدا کردن زنگ) و مرور دفترچه تلفن. صدای مکالمه همیشه روی خود گوشی باقی می‌ماند.",
            ifSkipped: "تماس‌ها به‌طور عادی روی گوشی زنگ می‌خورند و سایر بخش‌های Seam فعال می‌مانند.",
          },
          {
            id: "sms",
            tier: "optional",
            feature: "همگام‌سازی و ارسال پیامک دو سیم‌کارته",
            permissions: ["READ_SMS", "SEND_SMS", "RECEIVE_SMS"],
            why: "بارگذاری گفتگوهای پیامکی، دریافت آنی پیامک‌های جدید و ارسال پیامک از سیم‌کارت انتخابی شما در دسکتاپ.",
            ifSkipped: "تب پیامک‌ها راهنمای اعطای دسترسی نمایش می‌دهد و سایر قابلیت‌ها کاملاً فعال‌اند.",
          },
        ],
      },
      restrictedSettings: {
        badge: "راهنمای اندروید ۱۳، ۱۴ و ۱۵+ (نصب مستقیم APK)",
        title: "باز کردن قفل «تنظیمات محدودشده» (Restricted Settings) برای دسترسی اعلان‌ها",
        subtitle:
          "در اندروید ۱۳ به بالا، هنگام نصب مستقیم فایل `.apk` خارج از پلی‌استور، گزینه دسترسی به اعلان‌ها به‌صورت پیش‌فرض خاکستری است. برای فعال‌سازی یک‌باره این ۳ گام کوتاه را طی کنید:",
        steps: [
          {
            num: "۱",
            title: "ورود به صفحه اطلاعات برنامه Seam",
            detail: "در گوشی به مسیر Settings → Apps → Seam بروید.",
          },
          {
            num: "۲",
            title: "فعالسازی Allow restricted settings",
            detail:
              "منوی سه‌نقطه (⋮) بالای صفحه را بزنید، گزینه Allow restricted settings را انتخاب و با اثرانگشت یا رمز قفل تایید کنید.",
          },
          {
            num: "۳",
            title: "روشن کردن دسترسی اعلان‌ها",
            detail:
              "به برنامه Seam ← تنظیمات ← مجوزها (یا بخش Notification access اندروید) برگردید و کلید Seam را روشن کنید.",
          },
        ],
      },
      verifiable: {
        title: "فرآیند ساخت ۱۰۰٪ شفاف و قابل راستی‌آزمایی",
        description:
          "مستندات کامل پروتکل شبکه و فایل گردش‌کار GitHub Actions که تک‌تک بسته‌های لینوکس و فایل APK امضاشده را از سورس عمومی می‌سازد، به‌طور کامل قابل بررسی است.",
        ctaWorkflow: "مشاهده release.yml در گیت‌هاب",
        ctaProtocol: "مطالعه docs/PROTOCOL.md",
      },
    },
    faq: {
      eyebrow: "عیب‌یابی و پرسش‌های متداول",
      title: "آماده برای شرایط واقعی میزکار لینوکس — از Wayland و فایروال تا رام‌های سفارشی.",
      subtitle: "پاسخ‌های دقیق و دستورهای آماده کپی برای رایج‌ترین تنظیمات لینوکس و اندروید.",
      items: [
        {
          id: "firewall",
          question: "گوشی من از طریق وای‌فای نمی‌تواند کامپیوتر لینوکس را پیدا کند یا متصل شود.",
          answer:
            "مطمئن شوید هر دو دستگاه به یک شبکه یکسان متصل‌اند (گزینه AP/Client Isolation در مودم خاموش باشد) و پورت 51820/tcp (ارتباط اصلی و انتقال فایل) به همراه پورت 5353/udp (کشف خودکار mDNS) در فایروال لینوکس باز باشند:",
          commands: [
            {
              label: "فایروال UFW (در Ubuntu / Debian / Mint)",
              code: "sudo ufw allow 51820/tcp && sudo ufw allow 5353/udp",
            },
            {
              label: "فایروال firewalld (در Fedora / RHEL / openSUSE)",
              code: "sudo firewall-cmd --permanent --add-port=51820/tcp --add-service=mdns && sudo firewall-cmd --reload",
            },
          ],
        },
        {
          id: "battery",
          question: "چرا مدتی پس از خاموش شدن صفحه گوشی، اتصال پس‌زمینه قطع می‌شود؟",
          answer:
            "رابط‌های کاربری شرکت‌هایی مثل شیائومی (HyperOS)، سامسونگ (One UI) و آنر در صورت فعال بودن بهینه‌سازی باتری، پردازش‌های پس‌زمینه را می‌بندند. در اپلیکیشن اندروید Seam به بخش تنظیمات ← مجوزها بروید و گزینه باتری بدون محدودیت (Unrestricted Battery) را فعال کنید.",
        },
        {
          id: "usb_scrcpy",
          question: "چطور اتصال خودکار کابل USB و نمایش صفحه با scrcpy را فعال کنم؟",
          answer:
            "در گوشی وارد Developer Options شوید و USB Debugging را روشن کنید. در لینوکس بسته‌های adb و scrcpy را نصب کرده، کابل را متصل کنید و پیام تایید RSA روی گوشی را با تیک Always allow بپذیرید. سرویس Seam ظرف ۳ ثانیه تونل adb reverse tcp:51820 را برقرار می‌کند. با نصب scrcpy نسخه ۳ به بالا، استریم تک‌برنامه در نمایشگر مجازی نیز فعال می‌شود.",
        },
        {
          id: "wayland_nvidia",
          question: "در نشست Wayland با کارت گرافیک NVIDIA پنجره برنامه سیاه یا خالی نمایش داده می‌شود؟",
          answer:
            "از نسخه v0.1.1 به بعد، Seam پیش از راه‌اندازی GTK به‌صورت خودکار ترکیب Wayland + NVIDIA را تشخیص داده و متغیر WEBKIT_DISABLE_DMABUF_RENDERER=1 را اعمال می‌کند. در لپ‌تاپ‌های گرافیک هیبریدی خاص، می‌توانید برنامه را با این دستور صریح نیز اجرا کنید:",
          commands: [
            {
              label: "اجرای صریح با غیرفعال‌سازی رندرر DMA-BUF",
              code: "WEBKIT_DISABLE_DMABUF_RENDERER=1 ./Seam_*.AppImage",
            },
          ],
        },
        {
          id: "gnome_wayland",
          question: "آیا پنجره شناور اعلان‌ها علاوه بر KDE و Hyprland روی GNOME Wayland هم کار می‌کند؟",
          answer:
            "بله. در میزکارهای دارای پروتکل wlr-layer-shell (مانند KDE Plasma Wayland، Hyprland و Sway)، پنجره اعلان از طریق gtk-layer-shell در لایه سیستم قرار می‌گیرد و در GNOME Wayland و X11 نیز به‌صورت خودکار به پنجره بدون حاشیه و همیشه در بالا (گوشه بالا-راست نمایشگر) سوییچ می‌کند.",
        },
      ],
      roadmap: {
        eyebrow: "نقشه راه توسعه",
        title: "آنچه امروز آماده است — و گام‌های بعدی Seam.",
        subtitle: "توسعه متمرکز و بومی، بدون شلوغ کردن هسته برنامه.",
        shippedTitle: "منتشرشده در نسخه v0.1.x",
        upcomingTitle: "برنامه‌های پیش‌رو",
        shipped: [
          "اتصال چندمسیره: وای‌فای mDNS، تونل خودکار کابل USB و بلوتوث RFCOMM",
          "اعلان شناور Wayland/X11، پاسخ مستقیم، کپی خودکار OTP و صدای بومی",
          "استریم دوطرفه فایل‌های حجیم با HTTP/1.1 و پشتیبانی از Share Sheet اندروید",
          "پنجره تماس زنده، مخاطبین، پیامک دو سیم‌کارته و مدیریت داخلی scrcpy v3.0+",
          "تم تیره و روشن هماهنگ + پشتیبانی کامل از انگلیسی و فارسی (RTL)",
        ],
        upcoming: [
          "رمزنگاری اختیاری TLS در شبکه محلی با تایید اثرانگشت گواهی (Certificate Pinning)",
          "نسخه بومی دسکتاپ ویندوز ۱۰ و ۱۱ (.msi / .exe)",
          "انتشار بسته رسمی AUR برای آرچ لینوکس (seam-bin) و Flatpak",
          "کنترل دوطرفه پخش رسانه (MPRIS) و تنظیم صدای سیستم",
        ],
      },
    },
    footer: {
      tagline: "همراه سریع و کاملاً محلیِ دسکتاپ برای اندروید — بدون سرور ابری و بدون تله‌متری.",
      builtBy: "طراحی و توسعه توسط امین ذوالفقاری (@amzolfaghari)",
      license: "منتشرشده تحت مجوز متن‌باز MIT",
      links: {
        repo: "مخزن گیت‌هاب",
        releases: "آخرین نسخه",
        protocol: "مستندات پروتکل",
        issues: "گزارش باگ و پیشنهاد",
        readmeEn: "English README",
        readmeFa: "راهنمای فارسی",
      },
    },
  },
};
