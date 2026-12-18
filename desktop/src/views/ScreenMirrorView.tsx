import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  AppWindow,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  Layers,
  MonitorSmartphone,
  Play,
  Power,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Square,
  Terminal,
  Trash2,
  Usb,
  Volume1,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from "lucide-react";
import { CopyButton } from "@/components/common/CopyButton";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { useI18n } from "@/i18n/useI18n";
import { api } from "@/lib/ipc";
import type {
  AdbDevice,
  AdbKeyAction,
  MirrorKeyboardMode,
  MirrorPresetId,
  MirrorToolsStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "@/store/app";

interface PresetCardDef {
  id: Exclude<MirrorPresetId, "custom">;
  label: string;
  specs: string;
  hint: string;
  maxSize: number;
  maxFps: number;
  videoBitRate: string;
}

const FPS_OPTIONS = [120, 60, 30];
const BITRATE_OPTIONS = ["16M", "12M", "8M", "4M", "2M"];

function formatElapsed(startedAt: number | null, nowTick: number): string {
  if (!startedAt) return "00:00";
  const secs = Math.max(0, Math.floor((nowTick - startedAt) / 1000));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function isWindowsHost(): boolean {
  return navigator.userAgent.toLowerCase().includes("windows");
}

function ToolBadge({
  name,
  available,
  version,
  missingText,
}: {
  name: string;
  available: boolean;
  version: string | null;
  missingText: string;
}) {
  return (
    <Tooltip content={version ?? missingText}>
      <span
        dir="ltr"
        className={cn(
          "bidi-ltr inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] font-medium",
          available
            ? "border-[var(--ok-border)] bg-ok-soft text-ok"
            : "border-[var(--warn-border)] bg-warn-soft text-warn",
        )}
      >
        <span className={cn("size-1.5 rounded-full", available ? "bg-ok" : "bg-warn")} />
        {name}
      </span>
    </Tooltip>
  );
}

export function ScreenMirrorView() {
  const { t, fmt, err } = useI18n();
  const connection = useApp((s) => s.connection);
  const scrcpyStatus = useApp((s) => s.scrcpyStatus);
  const setScrcpyStatus = useApp((s) => s.setScrcpyStatus);
  const scrcpyLogs = useApp((s) => s.scrcpyLogs);
  const clearScrcpyLogs = useApp((s) => s.clearScrcpyLogs);
  const prefs = useApp((s) => s.mirrorPrefs);
  const updatePrefs = useApp((s) => s.updateMirrorPrefs);
  const toast = useApp((s) => s.toast);

  const [tools, setTools] = useState<MirrorToolsStatus | null>(null);
  const [devices, setDevices] = useState<AdbDevice[]>([]);
  const [selectedSerial, setSelectedSerial] = useState<string>("");
  const [scanning, setScanning] = useState(false);

  const [switchingWireless, setSwitchingWireless] = useState(false);
  const [wifiPopoverOpen, setWifiPopoverOpen] = useState(false);
  const [wifiAddrInput, setWifiAddrInput] = useState("");
  const [connectingWifi, setConnectingWifi] = useState(false);

  const [apps, setApps] = useState<string[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [appDropdownOpen, setAppDropdownOpen] = useState(false);
  const [appSearch, setAppSearch] = useState("");

  const [fineTuneOpen, setFineTuneOpen] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const consoleEndRef = useRef<HTMLDivElement | null>(null);
  const appPickerRef = useRef<HTMLDivElement | null>(null);
  const wifiPopoverRef = useRef<HTMLDivElement | null>(null);

  const qualityPresets: PresetCardDef[] = [
    {
      id: "balanced",
      label: t.mirror.presets.balanced.label,
      specs: t.mirror.presets.balanced.specs,
      hint: t.mirror.presets.balanced.hint,
      maxSize: 1920,
      maxFps: 60,
      videoBitRate: "8M",
    },
    {
      id: "ultra",
      label: t.mirror.presets.ultra.label,
      specs: t.mirror.presets.ultra.specs,
      hint: t.mirror.presets.ultra.hint,
      maxSize: 0,
      maxFps: 60,
      videoBitRate: "16M",
    },
    {
      id: "low",
      label: t.mirror.presets.low.label,
      specs: t.mirror.presets.low.specs,
      hint: t.mirror.presets.low.hint,
      maxSize: 1280,
      maxFps: 30,
      videoBitRate: "4M",
    },
  ];

  const resolutionOptions = [
    { label: t.mirror.nativeResolution, value: 0 },
    { label: "1920p", value: 1920 },
    { label: "1280p", value: 1280 },
    { label: "1024p", value: 1024 },
    { label: "800p", value: 800 },
  ];

  const remoteKeys: Array<{
    action: AdbKeyAction;
    label: string;
    icon: typeof ArrowLeft;
    danger?: boolean;
  }> = [
    { action: "back", label: t.mirror.remoteKeys.back, icon: ArrowLeft },
    { action: "home", label: t.mirror.remoteKeys.home, icon: Circle },
    { action: "recents", label: t.mirror.remoteKeys.recents, icon: Layers },
    { action: "vol_down", label: t.mirror.remoteKeys.vol_down, icon: Volume1 },
    { action: "vol_up", label: t.mirror.remoteKeys.vol_up, icon: Volume2 },
    { action: "mute", label: t.mirror.remoteKeys.mute, icon: VolumeX },
    { action: "power", label: t.mirror.remoteKeys.power, icon: Power, danger: true },
  ];

  const refreshDevicesAndTools = useCallback(async () => {
    setScanning(true);
    try {
      const [toolState, devList] = await Promise.all([
        api.mirror.checkTools(),
        api.mirror.listDevices().catch(() => [] as AdbDevice[]),
      ]);
      setTools(toolState);
      setDevices(devList);
      setSelectedSerial((prev) => {
        if (scrcpyStatus.running && scrcpyStatus.serial) return scrcpyStatus.serial;
        if (prev && devList.some((d) => d.serial === prev)) return prev;
        const readyWifi = devList.find((d) => d.state === "device" && d.transport === "wifi");
        const readyAny = devList.find((d) => d.state === "device");
        return readyWifi?.serial ?? readyAny?.serial ?? devList[0]?.serial ?? "";
      });
    } catch (e) {
      toast("error", err(e));
    } finally {
      setScanning(false);
    }
  }, [err, scrcpyStatus.running, scrcpyStatus.serial, toast]);

  useEffect(() => {
    void refreshDevicesAndTools();
  }, [refreshDevicesAndTools]);

  useEffect(() => {
    if (
      !wifiAddrInput &&
      connection.connected &&
      connection.activeTransport === "wifi" &&
      connection.remoteAddr
    ) {
      const ip = connection.remoteAddr.replace(/^::ffff:/, "");
      if (ip && ip !== "127.0.0.1") {
        setWifiAddrInput(`${ip}:5555`);
      }
    }
  }, [connection.activeTransport, connection.connected, connection.remoteAddr, wifiAddrInput]);

  useEffect(() => {
    if (!scrcpyStatus.running) return;
    setNowTick(Date.now());
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [scrcpyStatus.running]);

  useEffect(() => {
    if (consoleOpen) {
      consoleEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [consoleOpen, scrcpyLogs.length]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (appPickerRef.current && !appPickerRef.current.contains(e.target as Node)) {
        setAppDropdownOpen(false);
      }
      if (wifiPopoverRef.current && !wifiPopoverRef.current.contains(e.target as Node)) {
        setWifiPopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const selectedDevice = useMemo(
    () => devices.find((d) => d.serial === selectedSerial) ?? null,
    [devices, selectedSerial],
  );
  const firstReadyUsb = useMemo(
    () => devices.find((d) => d.transport === "usb" && d.state === "device") ?? null,
    [devices],
  );
  const activeDeviceSerial = scrcpyStatus.running
    ? (scrcpyStatus.serial ?? selectedSerial)
    : selectedSerial;

  const loadAppsForDevice = useCallback(
    async (serial: string) => {
      if (!serial) return;
      setLoadingApps(true);
      try {
        const list = await api.mirror.listApps(serial);
        setApps(list);
      } catch (e) {
        toast("error", err(e));
      } finally {
        setLoadingApps(false);
      }
    },
    [err, toast],
  );

  useEffect(() => {
    if (
      prefs.mode === "app_stream" &&
      selectedDevice?.state === "device" &&
      apps.length === 0 &&
      !loadingApps
    ) {
      void loadAppsForDevice(selectedDevice.serial);
    }
  }, [apps.length, loadAppsForDevice, loadingApps, prefs.mode, selectedDevice]);

  const filteredApps = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter((pkg) => pkg.toLowerCase().includes(q));
  }, [appSearch, apps]);

  const handleEnableWireless = async () => {
    const usbTarget =
      selectedDevice?.transport === "usb" && selectedDevice.state === "device"
        ? selectedDevice
        : firstReadyUsb;
    if (!usbTarget) return;

    setSwitchingWireless(true);
    try {
      const wifiSerial = await api.mirror.enableWireless(usbTarget.serial);
      toast("success", fmt(t.mirror.wirelessConnectedToast, { serial: wifiSerial }));
      const devList = await api.mirror.listDevices();
      setDevices(devList);
      setSelectedSerial(wifiSerial);
    } catch (e) {
      toast("error", err(e));
      setConsoleOpen(true);
    } finally {
      setSwitchingWireless(false);
    }
  };

  const handleConnectWifiIp = async () => {
    if (!wifiAddrInput.trim()) return;
    setConnectingWifi(true);
    try {
      const target = await api.mirror.connectWireless(wifiAddrInput.trim());
      toast("success", fmt(t.mirror.connectedIpToast, { target }));
      setWifiPopoverOpen(false);
      const devList = await api.mirror.listDevices();
      setDevices(devList);
      setSelectedSerial(target);
    } catch (e) {
      toast("error", err(e));
      setConsoleOpen(true);
    } finally {
      setConnectingWifi(false);
    }
  };

  const handleDisconnectWifi = async (serial: string) => {
    try {
      await api.mirror.disconnectWireless(serial);
      toast("info", fmt(t.mirror.disconnectedIpToast, { serial }));
      await refreshDevicesAndTools();
    } catch (e) {
      toast("error", err(e));
    }
  };

  const selectPreset = (p: PresetCardDef) => {
    updatePrefs({
      preset: p.id,
      maxSize: p.maxSize,
      maxFps: p.maxFps,
      videoBitRate: p.videoBitRate,
    });
  };

  const handleLaunch = async () => {
    if (!selectedDevice || selectedDevice.state !== "device") {
      toast("error", t.mirror.selectDeviceError);
      return;
    }
    if (prefs.mode === "app_stream" && !prefs.appPackage.trim()) {
      toast("error", t.mirror.pickAppError);
      setAppDropdownOpen(true);
      return;
    }
    setLaunching(true);
    try {
      const modelName = selectedDevice.model ?? selectedDevice.serial;
      const status = await api.mirror.start({
        serial: selectedDevice.serial,
        maxSize: prefs.maxSize,
        videoBitRate: prefs.videoBitRate,
        maxFps: prefs.maxFps,
        turnScreenOff: prefs.turnScreenOff,
        stayAwake: prefs.stayAwake,
        alwaysOnTop: prefs.alwaysOnTop,
        forwardAudio: prefs.forwardAudio,
        keyboardMode: prefs.keyboardMode,
        mode: prefs.mode,
        appPackage: prefs.mode === "app_stream" ? prefs.appPackage.trim() : null,
        windowTitle:
          prefs.mode === "app_stream" && prefs.appPackage
            ? `Seam — ${prefs.appPackage}`
            : `Seam — ${modelName}`,
      });
      setScrcpyStatus(status);
      toast(
        "success",
        prefs.mode === "app_stream"
          ? fmt(t.mirror.startedAppToast, { pkg: prefs.appPackage, model: modelName })
          : fmt(t.mirror.startedToast, { model: modelName }),
      );
    } catch (e) {
      toast("error", err(e));
      setConsoleOpen(true);
    } finally {
      setLaunching(false);
    }
  };

  const handleStop = async () => {
    setStopping(true);
    try {
      const status = await api.mirror.stop(scrcpyStatus.serial ?? undefined);
      setScrcpyStatus(status);
      toast("info", t.mirror.stoppedToast);
    } catch (e) {
      toast("error", err(e));
    } finally {
      setStopping(false);
    }
  };

  const handleKey = async (action: AdbKeyAction) => {
    if (!activeDeviceSerial) return;
    try {
      await api.mirror.sendKey(activeDeviceSerial, action);
    } catch (e) {
      toast("error", err(e));
    }
  };

  const toolsMissing = tools !== null && (!tools.adbAvailable || !tools.scrcpyAvailable);
  const installCmd = isWindowsHost()
    ? "winget install Genymobile.scrcpy"
    : "sudo apt install scrcpy adb   # or: sudo pacman -S scrcpy android-tools";
  const canLaunch =
    Boolean(tools?.scrcpyAvailable) &&
    selectedDevice?.state === "device" &&
    (prefs.mode === "mirror" || Boolean(prefs.appPackage.trim()));

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={t.mirror.title}
        description={t.mirror.description}
        actions={
          <div className="flex items-center gap-2">
            {tools && (
              <>
                <ToolBadge
                  name="adb"
                  available={tools.adbAvailable}
                  version={tools.adbVersion}
                  missingText={fmt(t.mirror.toolNotFound, { tool: "adb" })}
                />
                <ToolBadge
                  name="scrcpy"
                  available={tools.scrcpyAvailable}
                  version={tools.scrcpyVersion}
                  missingText={fmt(t.mirror.toolNotFound, { tool: "scrcpy" })}
                />
              </>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={scanning}
              onClick={() => void refreshDevicesAndTools()}
            >
              <RefreshCw className={cn(scanning && "animate-spin")} />
              {t.common.refresh}
            </Button>
          </div>
        }
      />

      <div className="flex-1 overflow-y-auto px-8 py-6">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 pb-8">
          {/* Missing scrcpy / adb warning */}
          {toolsMissing && (
            <div className="flex flex-col gap-3 rounded-2xl border border-[var(--warn-border)] bg-warn-soft px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
                <div>
                  <div className="text-[13px] font-medium text-fg">
                    {!tools.scrcpyAvailable && !tools.adbAvailable
                      ? t.mirror.missingBoth
                      : !tools.scrcpyAvailable
                        ? t.mirror.missingScrcpy
                        : t.mirror.missingAdb}
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted">{t.mirror.installHint}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-[var(--warn-border)] bg-surface px-3 py-1.5">
                <code dir="ltr" className="bidi-ltr selectable font-mono text-[11.5px] text-fg">
                  {installCmd}
                </code>
                <CopyButton value={installCmd} />
              </div>
            </div>
          )}

          {/* Target Devices Bar */}
          <section className="card-surface rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium tracking-[0.06em] text-subtle uppercase">
                  {t.mirror.targetDevices}
                </span>
                <Badge variant="neutral">{devices.length}</Badge>
              </div>

              <div className="flex items-center gap-2">
                {firstReadyUsb && (
                  <Button
                    variant="accent"
                    size="sm"
                    disabled={switchingWireless}
                    onClick={() => void handleEnableWireless()}
                  >
                    <Wifi className={cn(switchingWireless && "animate-pulse")} />
                    {switchingWireless ? t.mirror.switchingWireless : t.mirror.switchWireless}
                  </Button>
                )}

                <div ref={wifiPopoverRef} className="relative">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setWifiPopoverOpen((v) => !v)}
                  >
                    <Wifi />
                    {t.mirror.connectWifiIp}
                  </Button>

                  <AnimatePresence>
                    {wifiPopoverOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.98 }}
                        transition={{ duration: 0.14 }}
                        className="absolute end-0 z-30 mt-2 w-72 rounded-xl border border-line-strong bg-raised p-3.5 shadow-[var(--shadow-pop)]"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-[12px] font-medium text-fg">
                            {t.mirror.manualWifiTitle}
                          </span>
                          <button
                            type="button"
                            onClick={() => setWifiPopoverOpen(false)}
                            className="rounded p-0.5 text-subtle hover:text-fg"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                        <p className="mb-2.5 text-[11.5px] leading-relaxed text-muted">
                          {t.mirror.manualWifiHint}
                        </p>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleConnectWifiIp();
                          }}
                          className="flex items-center gap-2"
                        >
                          <Input
                            dir="ltr"
                            value={wifiAddrInput}
                            onChange={(e) => setWifiAddrInput(e.target.value)}
                            placeholder="192.168.1.42:5555"
                            className="bidi-ltr font-mono text-[12px]"
                            autoFocus
                          />
                          <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            disabled={!wifiAddrInput.trim() || connectingWifi}
                          >
                            {connectingWifi ? "…" : t.mirror.connectBtn}
                          </Button>
                        </form>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {devices.length === 0 ? (
              <div className="mt-3.5 flex items-center gap-3.5 rounded-xl border border-dashed border-line bg-canvas/55 px-4 py-4">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated text-subtle">
                  <Smartphone className="size-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-fg">{t.mirror.noDeviceTitle}</div>
                  <p className="mt-0.5 text-[12px] text-muted">{t.mirror.noDeviceDesc}</p>
                </div>
              </div>
            ) : (
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {devices.map((dev) => {
                  const active = selectedSerial === dev.serial;
                  const ready = dev.state === "device";
                  const isWifi = dev.transport === "wifi";
                  return (
                    <div
                      key={dev.serial}
                      onClick={() => setSelectedSerial(dev.serial)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedSerial(dev.serial);
                        }
                      }}
                      className={cn(
                        "group flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors outline-none",
                        active
                          ? "border-[var(--accent-border)] bg-accent-soft"
                          : "border-line bg-canvas/55 hover:border-line-strong hover:bg-hover",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-lg border",
                            active
                              ? "border-[var(--accent-border)] bg-surface text-accent"
                              : "border-line bg-elevated text-muted",
                          )}
                        >
                          {isWifi ? <Wifi className="size-4" /> : <Usb className="size-4" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span dir="auto" className="truncate text-[13px] font-medium text-fg">
                              {dev.model ?? dev.serial}
                            </span>
                            {isWifi ? (
                              <span className="inline-flex h-[19px] items-center rounded-[5px] border border-[var(--transport-wifi-border)] bg-[var(--transport-wifi-soft)] px-1.5 text-[10.5px] font-medium text-[var(--transport-wifi-fg)]">
                                {t.deviceCard.wifi}
                              </span>
                            ) : (
                              <span className="inline-flex h-[19px] items-center rounded-[5px] border border-[var(--transport-usb-border)] bg-[var(--transport-usb-soft)] px-1.5 text-[10.5px] font-medium text-[var(--transport-usb-fg)]">
                                {t.deviceCard.usb}
                              </span>
                            )}
                            {!ready && (
                              <Badge variant={dev.state === "unauthorized" ? "warn" : "danger"}>
                                {dev.state}
                              </Badge>
                            )}
                          </div>
                          <div
                            dir="ltr"
                            className="bidi-ltr mt-0.5 truncate text-start font-mono text-[11px] text-subtle tabular"
                          >
                            {dev.serial}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {isWifi && (
                          <Tooltip content={t.mirror.disconnectWifiTooltip}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDisconnectWifi(dev.serial);
                              }}
                              className="rounded-md p-1 text-subtle transition-colors hover:bg-hover hover:text-danger"
                              aria-label={`${t.mirror.disconnectWifiTooltip} ${dev.serial}`}
                            >
                              <X className="size-3.5" />
                            </button>
                          </Tooltip>
                        )}
                        <span
                          className={cn(
                            "flex size-4 items-center justify-center rounded-full border",
                            active
                              ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white"
                              : "border-line-strong bg-transparent",
                          )}
                        >
                          {active && <Check className="size-2.5" strokeWidth={3} />}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {selectedDevice && selectedDevice.state === "unauthorized" && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-[var(--warn-border)] bg-warn-soft px-3 py-2 text-[12px] text-warn">
                <AlertTriangle className="size-3.5 shrink-0" />
                <span>{t.mirror.unauthorizedHint}</span>
              </div>
            )}
          </section>

          {/* Hero Launch & Mode Card */}
          <section className="card-surface rounded-2xl">
            <div className="space-y-5 p-5">
              {/* Mode Segmented Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-[14px] font-medium text-fg">{t.mirror.displayModeTitle}</h2>
                  <p className="mt-0.5 text-[12px] text-muted">{t.mirror.displayModeDesc}</p>
                </div>

                <div className="inline-flex rounded-xl border border-line bg-canvas p-1">
                  <button
                    type="button"
                    onClick={() => updatePrefs({ mode: "mirror" })}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                      prefs.mode === "mirror"
                        ? "border border-line-strong bg-surface text-fg shadow-xs"
                        : "text-muted hover:text-fg",
                    )}
                  >
                    <MonitorSmartphone className="size-3.5" />
                    {t.mirror.modeFullScreen}
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePrefs({ mode: "app_stream" })}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                      prefs.mode === "app_stream"
                        ? "border border-line-strong bg-surface text-fg shadow-xs"
                        : "text-muted hover:text-fg",
                    )}
                  >
                    <AppWindow className="size-3.5" />
                    {t.mirror.modeAppStream}
                  </button>
                </div>
              </div>

              {/* Searchable App Package Picker */}
              {prefs.mode === "app_stream" && (
                <div
                  ref={appPickerRef}
                  className="rounded-xl border border-line bg-canvas/55 p-3.5"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] font-medium text-fg">
                        {t.mirror.targetAppLabel}
                      </span>
                      <Badge variant="neutral">
                        {fmt(t.mirror.installedCount, { count: apps.length })}
                      </Badge>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!selectedDevice || selectedDevice.state !== "device" || loadingApps}
                      onClick={() =>
                        selectedDevice && void loadAppsForDevice(selectedDevice.serial)
                      }
                    >
                      <RefreshCw className={cn(loadingApps && "animate-spin")} />
                      {t.mirror.reloadApps}
                    </Button>
                  </div>

                  <div className="relative">
                    <button
                      type="button"
                      disabled={!selectedDevice || selectedDevice.state !== "device"}
                      onClick={() => setAppDropdownOpen((v) => !v)}
                      className="flex h-9 w-full items-center justify-between rounded-lg border border-line bg-surface px-3 text-start text-[12.5px] transition-colors hover:border-line-strong disabled:opacity-45"
                    >
                      <span
                        dir={prefs.appPackage ? "ltr" : "auto"}
                        className={cn(
                          "truncate",
                          prefs.appPackage ? "bidi-ltr font-mono text-fg" : "text-subtle",
                        )}
                      >
                        {prefs.appPackage ||
                          (loadingApps ? t.mirror.loadingApps : t.mirror.pickAppPlaceholder)}
                      </span>
                      <ChevronDown className="size-3.5 shrink-0 text-subtle" />
                    </button>

                    <AnimatePresence>
                      {appDropdownOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 4 }}
                          transition={{ duration: 0.12 }}
                          className="absolute inset-x-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-line-strong bg-raised shadow-[var(--shadow-pop)]"
                        >
                          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
                            <Search className="size-3.5 shrink-0 text-subtle" />
                            <input
                              dir="ltr"
                              value={appSearch}
                              onChange={(e) => setAppSearch(e.target.value)}
                              placeholder={t.mirror.filterAppsPlaceholder}
                              autoFocus
                              className="w-full bg-transparent font-mono text-[12px] text-fg placeholder:text-subtle outline-none"
                            />
                          </div>
                          <div className="max-h-52 overflow-y-auto p-1">
                            {filteredApps.length === 0 ? (
                              <div className="px-3 py-4 text-center text-[12px] text-muted">
                                {loadingApps ? t.mirror.loadingApps : t.mirror.noMatchingApps}
                              </div>
                            ) : (
                              filteredApps.map((pkg) => {
                                const selected = prefs.appPackage === pkg;
                                return (
                                  <button
                                    key={pkg}
                                    type="button"
                                    onClick={() => {
                                      updatePrefs({ appPackage: pkg });
                                      setAppDropdownOpen(false);
                                    }}
                                    className={cn(
                                      "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-start font-mono text-[12px] transition-colors",
                                      selected
                                        ? "bg-accent-soft text-accent"
                                        : "text-fg hover:bg-hover",
                                    )}
                                  >
                                    <span dir="ltr" className="bidi-ltr truncate">
                                      {pkg}
                                    </span>
                                    {selected && <Check className="size-3.5 shrink-0" />}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              )}

              {/* Quality Presets */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium tracking-[0.06em] text-subtle uppercase">
                    {t.mirror.presetHeading}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFineTuneOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted transition-colors hover:text-fg"
                  >
                    <SlidersHorizontal className="size-3.5" />
                    {t.mirror.fineTuneToggle}
                    {fineTuneOpen ? (
                      <ChevronDown className="size-3.5" />
                    ) : (
                      <ChevronRight className="size-3.5 rtl:rotate-180" />
                    )}
                  </button>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  {qualityPresets.map((p) => {
                    const active = prefs.preset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => selectPreset(p)}
                        className={cn(
                          "rounded-xl border p-3.5 text-start transition-colors",
                          active
                            ? "border-[var(--accent-border)] bg-accent-soft"
                            : "border-line bg-canvas/55 hover:border-line-strong hover:bg-hover",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-medium text-fg">{p.label}</span>
                          {p.id === "balanced" && (
                            <Badge variant="accent">{t.mirror.defaultBadge}</Badge>
                          )}
                        </div>
                        <div dir="ltr" className="bidi-ltr mt-1 text-start font-mono text-[11px] text-fg tabular">
                          {p.specs}
                        </div>
                        <div className="mt-1 text-[11px] text-subtle">{p.hint}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Expandable Fine-Tuning Controls */}
                <AnimatePresence initial={false}>
                  {fineTuneOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-1 grid gap-3 rounded-xl border border-line bg-canvas/55 p-4 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="space-y-1.5">
                          <span className="block text-[11px] font-medium text-muted">
                            {t.mirror.maxResolution}
                          </span>
                          <select
                            value={prefs.maxSize}
                            onChange={(e) =>
                              updatePrefs({
                                preset: "custom",
                                maxSize: Number(e.target.value),
                              })
                            }
                            className="h-8 w-full rounded-md border border-line bg-surface px-2.5 font-mono text-[12px] text-fg outline-none focus:border-[var(--accent-primary)]/50"
                          >
                            {resolutionOptions.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="space-y-1.5">
                          <span className="block text-[11px] font-medium text-muted">
                            {t.mirror.frameRate}
                          </span>
                          <select
                            dir="ltr"
                            value={prefs.maxFps}
                            onChange={(e) =>
                              updatePrefs({
                                preset: "custom",
                                maxFps: Number(e.target.value),
                              })
                            }
                            className="h-8 w-full rounded-md border border-line bg-surface px-2.5 font-mono text-[12px] text-fg outline-none focus:border-[var(--accent-primary)]/50"
                          >
                            {FPS_OPTIONS.map((fps) => (
                              <option key={fps} value={fps}>
                                {fps} FPS
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="space-y-1.5">
                          <span className="block text-[11px] font-medium text-muted">
                            {t.mirror.bitrate}
                          </span>
                          <select
                            dir="ltr"
                            value={prefs.videoBitRate}
                            onChange={(e) =>
                              updatePrefs({
                                preset: "custom",
                                videoBitRate: e.target.value,
                              })
                            }
                            className="h-8 w-full rounded-md border border-line bg-surface px-2.5 font-mono text-[12px] text-fg outline-none focus:border-[var(--accent-primary)]/50"
                          >
                            {BITRATE_OPTIONS.map((rate) => (
                              <option key={rate} value={rate}>
                                {rate}bps
                              </option>
                            ))}
                          </select>
                        </label>

                        <div className="space-y-1.5">
                          <span className="block text-[11px] font-medium text-muted">
                            {t.mirror.keyboardMode}
                          </span>
                          <div className="grid h-8 grid-cols-2 rounded-md border border-line bg-surface p-0.5">
                            {(
                              [
                                { id: "sdk", label: t.mirror.keyboardStandard },
                                { id: "uhid", label: t.mirror.keyboardMultilingual },
                              ] as Array<{ id: MirrorKeyboardMode; label: string }>
                            ).map((km) => {
                              const active = prefs.keyboardMode === km.id;
                              return (
                                <button
                                  key={km.id}
                                  type="button"
                                  onClick={() => updatePrefs({ keyboardMode: km.id })}
                                  title={km.label}
                                  className={cn(
                                    "truncate rounded-[4px] px-1.5 text-[11px] font-medium transition-colors",
                                    active
                                      ? "bg-elevated text-fg shadow-xs"
                                      : "text-subtle hover:text-fg",
                                  )}
                                >
                                  {km.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Behavior Toggles */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {[
                  {
                    key: "turnScreenOff" as const,
                    label: t.mirror.toggles.turnScreenOffTitle,
                    desc: t.mirror.toggles.turnScreenOffDesc,
                    checked: prefs.turnScreenOff,
                  },
                  {
                    key: "stayAwake" as const,
                    label: t.mirror.toggles.stayAwakeTitle,
                    desc: t.mirror.toggles.stayAwakeDesc,
                    checked: prefs.stayAwake,
                  },
                  {
                    key: "alwaysOnTop" as const,
                    label: t.mirror.toggles.alwaysOnTopTitle,
                    desc: t.mirror.toggles.alwaysOnTopDesc,
                    checked: prefs.alwaysOnTop,
                  },
                  {
                    key: "forwardAudio" as const,
                    label: t.mirror.toggles.forwardAudioTitle,
                    desc: t.mirror.toggles.forwardAudioDesc,
                    checked: prefs.forwardAudio,
                  },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-4 rounded-xl border border-line bg-canvas/50 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-fg">{item.label}</div>
                      <div className="truncate text-[11.5px] text-muted">{item.desc}</div>
                    </div>
                    <Switch
                      checked={item.checked}
                      onCheckedChange={(v) => updatePrefs({ [item.key]: v })}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Session Launch / Status Footer */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-elevated/60 px-5 py-3.5">
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    "size-2 rounded-full",
                    scrcpyStatus.running ? "animate-pulse bg-ok" : "bg-subtle",
                  )}
                />
                {scrcpyStatus.running ? (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-[13px] font-medium text-fg">
                      {scrcpyStatus.mode === "app_stream" && scrcpyStatus.appPackage
                        ? fmt(t.mirror.streamingApp, { pkg: scrcpyStatus.appPackage })
                        : t.mirror.sessionActive}
                    </span>
                    <Badge variant="ok" className="font-mono tabular">
                      {formatElapsed(scrcpyStatus.startedAt, nowTick)}
                    </Badge>
                    <span dir="ltr" className="bidi-ltr font-mono text-[11.5px] text-muted">
                      {scrcpyStatus.serial}
                    </span>
                  </div>
                ) : (
                  <span className="text-[12.5px] text-muted">
                    {selectedDevice
                      ? fmt(t.mirror.readySummary, {
                          device: selectedDevice.model ?? selectedDevice.serial,
                          res:
                            prefs.maxSize === 0
                              ? t.mirror.nativeResolution
                              : `${prefs.maxSize}p`,
                          fps: prefs.maxFps,
                        })
                      : t.mirror.connectAdbPrompt}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {scrcpyStatus.running && (
                  <Button
                    variant="danger"
                    size="md"
                    disabled={stopping}
                    onClick={() => void handleStop()}
                  >
                    <Square className="size-3.5 fill-current" />
                    {stopping ? t.mirror.stoppingMirror : t.mirror.stopMirror}
                  </Button>
                )}
                <Button
                  variant={scrcpyStatus.running ? "secondary" : "primary"}
                  size="md"
                  disabled={!canLaunch || launching}
                  onClick={() => void handleLaunch()}
                >
                  <Play className="size-3.5 fill-current" />
                  {launching
                    ? t.mirror.launching
                    : scrcpyStatus.running
                      ? t.mirror.relaunch
                      : prefs.mode === "app_stream"
                        ? t.mirror.launchApp
                        : t.mirror.launchMirror}
                </Button>
              </div>
            </div>
          </section>

          {/* Quick Remote Controls Strip */}
          <section className="card-surface rounded-2xl px-4 py-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-[11px] font-medium tracking-[0.06em] text-subtle uppercase">
                {t.mirror.remoteHeading}
              </span>
              <span dir="ltr" className="bidi-ltr font-mono text-[11px] text-subtle">
                {activeDeviceSerial ? activeDeviceSerial : t.mirror.noDeviceSelected}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {remoteKeys.map((rk) => {
                const Icon = rk.icon;
                return (
                  <Button
                    key={rk.action}
                    variant={rk.danger ? "outline" : "secondary"}
                    size="md"
                    disabled={!selectedDevice || selectedDevice.state !== "device"}
                    onClick={() => void handleKey(rk.action)}
                    className={cn(
                      "h-12 flex-col gap-1 px-2 py-1.5 text-[11px]",
                      rk.danger && "hover:border-[var(--warn-border)] hover:text-warn",
                    )}
                  >
                    <Icon className="size-3.5" />
                    <span className="truncate">{rk.label}</span>
                  </Button>
                );
              })}
            </div>
          </section>

          {/* Collapsible Live Console */}
          <section className="card-surface overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between px-4 py-3">
              <button
                type="button"
                onClick={() => setConsoleOpen((v) => !v)}
                className="flex items-center gap-2 text-[12.5px] font-medium text-fg"
              >
                {consoleOpen ? (
                  <ChevronDown className="size-3.5 text-muted" />
                ) : (
                  <ChevronRight className="size-3.5 text-muted rtl:rotate-180" />
                )}
                <Terminal className="size-3.5 text-accent" />
                <span>{t.mirror.consoleTitle}</span>
                <Badge variant="neutral" className="font-mono tabular">
                  {scrcpyLogs.length}
                </Badge>
              </button>

              {scrcpyLogs.length > 0 && (
                <Button variant="ghost" size="sm" onClick={clearScrcpyLogs}>
                  <Trash2 />
                  {t.common.clear}
                </Button>
              )}
            </div>

            <AnimatePresence initial={false}>
              {consoleOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="overflow-hidden border-t border-line bg-canvas/85"
                >
                  <div
                    dir="ltr"
                    className="bidi-ltr selectable max-h-52 overflow-y-auto p-3.5 text-start font-mono text-[11.5px] leading-relaxed"
                  >
                    {scrcpyLogs.length === 0 ? (
                      <div className="py-4 text-center text-subtle">{t.mirror.consoleEmpty}</div>
                    ) : (
                      scrcpyLogs.map((entry, idx) => (
                        <div
                          key={`${entry.timestamp}-${idx}`}
                          className={cn(
                            "break-all",
                            entry.level === "cmd"
                              ? "text-accent"
                              : entry.level === "error"
                                ? "text-danger"
                                : entry.level === "warn"
                                  ? "text-warn"
                                  : "text-fg",
                          )}
                        >
                          {entry.line}
                        </div>
                      ))
                    )}
                    <div ref={consoleEndRef} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>
      </div>
    </div>
  );
}
