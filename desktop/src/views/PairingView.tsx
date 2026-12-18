import { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  Bluetooth,
  Cable,
  CheckCircle2,
  Eye,
  EyeOff,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Unplug,
  Usb,
  Wifi,
} from "lucide-react";
import { CopyButton } from "@/components/common/CopyButton";
import { PageHeader } from "@/components/common/PageHeader";
import { SeamLogo } from "@/components/common/SeamLogo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { useI18n } from "@/i18n/useI18n";
import { api } from "@/lib/ipc";
import type { ActiveTransport, ConnectionMode } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "@/store/app";

const MODE_ACCENTS: Record<
  ConnectionMode,
  {
    iconClass: string;
    activeCardStyle: string;
    pillStyle: string;
  }
> = {
  auto: {
    iconClass: "text-[var(--transport-auto-fg)]",
    activeCardStyle:
      "border-[var(--transport-auto-border)] bg-[var(--transport-auto-soft)]",
    pillStyle:
      "border-[var(--transport-auto-border)] bg-[var(--transport-auto-soft)] text-[var(--transport-auto-fg)]",
  },
  wifi: {
    iconClass: "text-[var(--transport-wifi-fg)]",
    activeCardStyle:
      "border-[var(--transport-wifi-border)] bg-[var(--transport-wifi-soft)]",
    pillStyle:
      "border-[var(--transport-wifi-border)] bg-[var(--transport-wifi-soft)] text-[var(--transport-wifi-fg)]",
  },
  usb: {
    iconClass: "text-[var(--transport-usb-fg)]",
    activeCardStyle:
      "border-[var(--transport-usb-border)] bg-[var(--transport-usb-soft)]",
    pillStyle:
      "border-[var(--transport-usb-border)] bg-[var(--transport-usb-soft)] text-[var(--transport-usb-fg)]",
  },
  bluetooth: {
    iconClass: "text-[var(--transport-bt-fg)]",
    activeCardStyle:
      "border-[var(--transport-bt-border)] bg-[var(--transport-bt-soft)]",
    pillStyle:
      "border-[var(--transport-bt-border)] bg-[var(--transport-bt-soft)] text-[var(--transport-bt-fg)]",
  },
};

function FieldRow({
  label,
  value,
  mono = true,
  masked = false,
  revealTitle,
  hideTitle,
  onToggleMask,
}: {
  label: string;
  value: string;
  mono?: boolean;
  masked?: boolean;
  revealTitle?: string;
  hideTitle?: string;
  onToggleMask?: () => void;
}) {
  const shown = masked ? "•".repeat(Math.min(value.length, 24)) : value;
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <span className="text-[12px] text-muted">{label}</span>
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          dir="ltr"
          className={cn(
            "bidi-ltr selectable truncate text-[12.5px] text-fg",
            mono && "font-mono tabular",
          )}
        >
          {shown}
        </span>
        {onToggleMask && (
          <Tooltip content={masked ? (revealTitle ?? "") : (hideTitle ?? "")}>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={masked ? revealTitle : hideTitle}
              onClick={onToggleMask}
            >
              {masked ? <Eye /> : <EyeOff />}
            </Button>
          </Tooltip>
        )}
        <CopyButton value={value} />
      </div>
    </div>
  );
}

function ActiveTransportBadge({ transport }: { transport: ActiveTransport | null }) {
  const { t } = useI18n();
  if (!transport) return <Badge variant="ok">{t.pairing.status.authenticated}</Badge>;
  if (transport === "usb") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--transport-usb-border)] bg-[var(--transport-usb-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--transport-usb-fg)]">
        <Usb className="size-3" />
        {t.pairing.status.usbBadge}
      </span>
    );
  }
  if (transport === "bluetooth") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--transport-bt-border)] bg-[var(--transport-bt-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--transport-bt-fg)]">
        <Bluetooth className="size-3" />
        {t.pairing.status.btBadge}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--transport-wifi-border)] bg-[var(--transport-wifi-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--transport-wifi-fg)]">
      <Wifi className="size-3" />
      {t.pairing.status.wifiBadge}
    </span>
  );
}

export function PairingView() {
  const { t, fmt, err } = useI18n();
  const pairing = useApp((s) => s.pairing);
  const setPairing = useApp((s) => s.setPairing);
  const connection = useApp((s) => s.connection);
  const server = useApp((s) => s.server);
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const usbBridge = useApp((s) => s.usbBridge);
  const setUsbBridge = useApp((s) => s.setUsbBridge);
  const bluetoothStatus = useApp((s) => s.bluetoothStatus);
  const setBluetoothStatus = useApp((s) => s.setBluetoothStatus);
  const toast = useApp((s) => s.toast);

  const [maskToken, setMaskToken] = useState(true);
  const [rotating, setRotating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [usbBusy, setUsbBusy] = useState(false);
  const [btBusy, setBtBusy] = useState(false);
  const [modeBusy, setModeBusy] = useState(false);

  const mode: ConnectionMode = settings?.connectionMode ?? "auto";

  const modes: Array<{
    id: ConnectionMode;
    label: string;
    hint: string;
    recommended?: boolean;
  }> = [
    { id: "auto", label: t.pairing.modes.auto.label, hint: t.pairing.modes.auto.hint, recommended: true },
    { id: "wifi", label: t.pairing.modes.wifi.label, hint: t.pairing.modes.wifi.hint },
    { id: "usb", label: t.pairing.modes.usb.label, hint: t.pairing.modes.usb.hint },
    { id: "bluetooth", label: t.pairing.modes.bluetooth.label, hint: t.pairing.modes.bluetooth.hint },
  ];

  const refreshTransports = useCallback(async () => {
    setRefreshing(true);
    try {
      const [nextPairing, nextUsb, nextBt] = await Promise.all([
        api.getPairingInfo(),
        api.usb.getStatus().catch(() => null),
        api.bluetooth.getStatus().catch(() => null),
      ]);
      setPairing(nextPairing);
      if (nextUsb) setUsbBridge(nextUsb);
      if (nextBt) setBluetoothStatus(nextBt);
    } catch (e) {
      toast("error", err(e));
    } finally {
      setRefreshing(false);
    }
  }, [err, setBluetoothStatus, setPairing, setUsbBridge, toast]);

  useEffect(() => {
    void Promise.all([
      api.usb.getStatus().then(setUsbBridge).catch(() => {}),
      api.bluetooth.getStatus().then(setBluetoothStatus).catch(() => {}),
    ]);
  }, [setBluetoothStatus, setUsbBridge]);

  const handleModeChange = async (nextMode: ConnectionMode) => {
    if (nextMode === mode || modeBusy) return;
    setModeBusy(true);
    try {
      const updated = await api.setConnectionMode(nextMode);
      setSettings(updated);
      const [nextUsb, nextBt] = await Promise.all([
        api.usb.getStatus().catch(() => null),
        api.bluetooth.getStatus().catch(() => null),
      ]);
      if (nextUsb) setUsbBridge(nextUsb);
      if (nextBt) setBluetoothStatus(nextBt);
    } catch (e) {
      toast("error", err(e));
    } finally {
      setModeBusy(false);
    }
  };

  const handleRegenerate = async () => {
    setRotating(true);
    try {
      const next = await api.regenerateToken();
      setPairing(next);
      toast("info", t.pairing.tokenRegenerated);
    } catch (e) {
      toast("error", err(e));
    } finally {
      setRotating(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      await api.disconnectDevice();
    } catch (e) {
      toast("error", err(e));
    }
  };

  const handleToggleUsbAutoBridge = async (enabled: boolean) => {
    try {
      const next = await api.usb.setAutoBridge(enabled);
      setUsbBridge(next);
    } catch (e) {
      toast("error", err(e));
    }
  };

  const handleBridgeUsbNow = async (serial?: string) => {
    setUsbBusy(true);
    try {
      const next = await api.usb.setupReverse(serial);
      setUsbBridge(next);
      toast("success", fmt(t.pairing.usbCard.bridgedToast, { port: next.activePort }));
    } catch (e) {
      toast("error", err(e));
    } finally {
      setUsbBusy(false);
    }
  };

  const handleRemoveUsbBridge = async (serial?: string) => {
    setUsbBusy(true);
    try {
      const next = await api.usb.removeReverse(serial);
      setUsbBridge(next);
      toast("info", t.pairing.usbCard.removedToast);
    } catch (e) {
      toast("error", err(e));
    } finally {
      setUsbBusy(false);
    }
  };

  const handleRefreshBt = async () => {
    setBtBusy(true);
    try {
      const next = await api.bluetooth.refreshDevices();
      setBluetoothStatus(next);
    } catch (e) {
      toast("error", err(e));
    } finally {
      setBtBusy(false);
    }
  };

  const qrPayload =
    pairing?.qrPayload ??
    JSON.stringify({
      pl: 1,
      host: "127.0.0.1",
      port: 51820,
      token: "initializing",
      name: "Seam Desktop",
      id: "local",
    });

  const port = pairing?.port ?? server?.port ?? 51820;
  const usbBridgedCount = usbBridge?.bridgedSerials.length ?? 0;
  const usbDeviceCount = usbBridge?.usbDevices.length ?? 0;

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={t.pairing.title}
        description={t.pairing.description}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={refreshing}
              onClick={() => void refreshTransports()}
            >
              <RefreshCw className={cn(refreshing && "animate-spin")} />
              {t.common.refreshStatus}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={rotating}
              onClick={() => void handleRegenerate()}
            >
              <RotateCcw className={cn(rotating && "animate-spin")} />
              {t.pairing.regenerateToken}
            </Button>
          </div>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-8 py-6">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 pb-8">
          {/* Segmented Connection Mode Switcher (4 distinct transport accents) */}
          <div className="card-surface rounded-2xl p-2">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {modes.map((m) => {
                const active = mode === m.id;
                const accent = MODE_ACCENTS[m.id];
                const Icon =
                  m.id === "auto"
                    ? Sparkles
                    : m.id === "wifi"
                      ? Wifi
                      : m.id === "usb"
                        ? Usb
                        : Bluetooth;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={modeBusy}
                    onClick={() => void handleModeChange(m.id)}
                    className={cn(
                      "flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-start transition-colors",
                      active
                        ? accent.activeCardStyle
                        : "border-transparent hover:bg-hover",
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[13px] font-medium text-fg">
                        <Icon className={cn("size-3.5", active ? accent.iconClass : "text-muted")} />
                        {m.label}
                      </span>
                      {m.recommended && (
                        <span
                          className={cn(
                            "rounded-full border px-1.5 py-px text-[9.5px] font-medium",
                            MODE_ACCENTS.auto.pillStyle,
                          )}
                        >
                          {t.pairing.recommended}
                        </span>
                      )}
                    </div>
                    <span className="mt-0.5 text-[11px] text-muted">{m.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Connection Status Card */}
          <div className="card-surface rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "size-2 rounded-full",
                    connection.connected ? "bg-ok" : "bg-subtle",
                  )}
                />
                <span className="text-[13.5px] font-medium text-fg">
                  {connection.connected
                    ? fmt(t.pairing.status.connectedTo, {
                        name: connection.device?.name ?? "Android",
                      })
                    : mode === "bluetooth"
                      ? t.pairing.status.waitingBt
                      : mode === "usb"
                        ? t.pairing.status.waitingUsb
                        : t.pairing.status.waitingAny}
                </span>
              </div>

              {connection.connected ? (
                <ActiveTransportBadge transport={connection.activeTransport} />
              ) : mode === "bluetooth" ? (
                bluetoothStatus?.listening ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--transport-bt-border)] bg-[var(--transport-bt-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--transport-bt-fg)]">
                    <Bluetooth className="size-3" />
                    {t.pairing.status.btListening}
                  </span>
                ) : (
                  <Badge variant="neutral">{t.pairing.status.btIdle}</Badge>
                )
              ) : server?.running ? (
                <Badge variant="neutral">
                  {mode === "usb"
                    ? fmt(t.pairing.status.listeningUsb, { port: server.port })
                    : fmt(t.pairing.status.listeningPort, { port: server.port })}
                </Badge>
              ) : (
                <Badge variant="danger">{t.pairing.status.listenerOffline}</Badge>
              )}
            </div>

            {server?.error && mode !== "bluetooth" && (
              <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-[var(--danger-border)] bg-danger-soft px-3 py-2 text-[12px] text-danger">
                <span className="truncate">{server.error}</span>
                <Button size="sm" variant="danger" onClick={() => void api.restartServer()}>
                  {t.common.retry}
                </Button>
              </div>
            )}

            {connection.connected && connection.device ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line-strong bg-elevated">
                    <Smartphone className="size-4 text-ok" />
                  </div>
                  <div className="min-w-0">
                    <div dir="auto" className="truncate text-[13px] font-medium text-fg">
                      {connection.device.model ?? connection.device.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                      <span dir="ltr" className="bidi-ltr font-mono tabular">
                        {connection.remoteAddr ?? t.common.connected}
                      </span>
                      <span>·</span>
                      <span>
                        {fmt(t.pairing.status.androidVersion, {
                          version: connection.device.osVersion ?? "—",
                        })}
                      </span>
                    </div>
                  </div>
                </div>
                <Button variant="danger" size="sm" onClick={() => void handleDisconnect()}>
                  <Unplug />
                  {t.pairing.status.disconnect}
                </Button>
              </div>
            ) : (
              <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">
                {mode === "usb"
                  ? t.pairing.status.modeHintUsb
                  : mode === "bluetooth"
                    ? t.pairing.status.modeHintBt
                    : t.pairing.status.modeHintDefault}{" "}
                {mode !== "bluetooth" && (
                  <span dir="ltr" className="bidi-ltr font-mono text-fg">
                    {port}
                  </span>
                )}
              </p>
            )}
          </div>

          {/* Auto Mode: Live 3-Pill Transport Readiness Bar (distinct accents) */}
          {mode === "auto" && (
            <div className="grid gap-3 sm:grid-cols-3">
              {/* USB Pill (Emerald) */}
              <div className="card-surface flex items-center justify-between gap-3 rounded-xl px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--transport-usb-border)] bg-[var(--transport-usb-soft)] text-[var(--transport-usb-fg)]">
                    <Usb className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-fg">
                      {t.pairing.standbyCards.usbTitle}
                    </div>
                    <div className="truncate font-mono text-[11px] text-muted">
                      {usbBridgedCount > 0
                        ? fmt(t.pairing.standbyCards.usbActive, { port })
                        : usbDeviceCount > 0
                          ? fmt(t.pairing.standbyCards.usbDetected, { count: usbDeviceCount })
                          : t.pairing.standbyCards.usbNone}
                    </div>
                  </div>
                </div>
                <Badge variant={usbBridgedCount > 0 ? "ok" : "neutral"}>
                  {usbBridgedCount > 0
                    ? t.pairing.standbyCards.usbReady
                    : t.pairing.standbyCards.usbStandby}
                </Badge>
              </div>

              {/* Wi-Fi Pill (Cyan) */}
              <div className="card-surface flex items-center justify-between gap-3 rounded-xl px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--transport-wifi-border)] bg-[var(--transport-wifi-soft)] text-[var(--transport-wifi-fg)]">
                    <Wifi className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-fg">
                      {t.pairing.standbyCards.wifiTitle}
                    </div>
                    <div dir="ltr" className="bidi-ltr truncate font-mono text-[11px] text-muted">
                      {pairing?.host && pairing.host !== "127.0.0.1"
                        ? `${pairing.host}:${port}`
                        : `:${port}`}
                    </div>
                  </div>
                </div>
                <span
                  className={cn(
                    "inline-flex h-[19px] items-center rounded-[5px] border px-1.5 text-[10.5px] font-medium whitespace-nowrap",
                    server?.running
                      ? MODE_ACCENTS.wifi.pillStyle
                      : "border-[var(--danger-border)] bg-danger-soft text-danger",
                  )}
                >
                  {server?.running
                    ? t.pairing.standbyCards.wifiListening
                    : t.pairing.standbyCards.wifiOffline}
                </span>
              </div>

              {/* Bluetooth Pill (Classic Blue) */}
              <div className="card-surface flex items-center justify-between gap-3 rounded-xl px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--transport-bt-border)] bg-[var(--transport-bt-soft)] text-[var(--transport-bt-fg)]">
                    <Bluetooth className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-fg">
                      {t.pairing.standbyCards.btTitle}
                    </div>
                    <div dir="ltr" className="bidi-ltr truncate font-mono text-[11px] text-muted">
                      {bluetoothStatus?.address ??
                        (bluetoothStatus?.supported
                          ? t.pairing.standbyCards.btNoAdapter
                          : t.pairing.standbyCards.btUnsupported)}
                    </div>
                  </div>
                </div>
                <span
                  className={cn(
                    "inline-flex h-[19px] items-center rounded-[5px] border px-1.5 text-[10.5px] font-medium whitespace-nowrap",
                    bluetoothStatus?.listening
                      ? MODE_ACCENTS.bluetooth.pillStyle
                      : bluetoothStatus?.powered
                        ? "border-line bg-[var(--bg-subtle)] text-muted"
                        : "border-[var(--warn-border)] bg-warn-soft text-warn",
                  )}
                >
                  {bluetoothStatus?.listening
                    ? t.pairing.standbyCards.btListening
                    : bluetoothStatus?.powered
                      ? t.pairing.standbyCards.btIdle
                      : bluetoothStatus?.supported
                        ? t.pairing.standbyCards.btOff
                        : t.pairing.standbyCards.btUnavailable}
                </span>
              </div>
            </div>
          )}

          {/* USB Mode Dedicated Setup Card */}
          {mode === "usb" && (
            <div className="card-surface space-y-4 rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl border border-[var(--transport-usb-border)] bg-[var(--transport-usb-soft)] text-[var(--transport-usb-fg)]">
                    <Cable className="size-5" />
                  </div>
                  <div>
                    <div className="text-[14px] font-semibold text-fg">
                      {t.pairing.usbCard.title}
                    </div>
                    <p className="text-[12px] text-muted">
                      {fmt(t.pairing.usbCard.subtitle, { port })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-[12px] text-muted">
                    <span>{t.pairing.usbCard.autoBridge}</span>
                    <Switch
                      checked={settings?.usbAutoBridge ?? usbBridge?.autoBridgeEnabled ?? true}
                      onCheckedChange={(v) => void handleToggleUsbAutoBridge(v)}
                    />
                  </label>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={usbBusy || !usbBridge?.adbAvailable}
                    onClick={() => void handleBridgeUsbNow()}
                  >
                    <Usb />
                    {t.pairing.usbCard.bridgeNow}
                  </Button>
                </div>
              </div>

              {usbBridge && !usbBridge.adbAvailable && (
                <div className="flex items-center gap-2.5 rounded-xl border border-[var(--warn-border)] bg-warn-soft px-3.5 py-2.5 text-[12px] text-fg">
                  <AlertTriangle className="size-4 shrink-0 text-warn" />
                  <span>{t.pairing.usbCard.adbMissing}</span>
                </div>
              )}

              {usbBridge?.lastError && (
                <div className="rounded-xl border border-[var(--danger-border)] bg-danger-soft px-3.5 py-2 text-[12px] text-danger">
                  {usbBridge.lastError}
                </div>
              )}

              <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-canvas/60">
                {!usbBridge || usbBridge.usbDevices.length === 0 ? (
                  <div className="px-4 py-4 text-[12.5px] text-muted">
                    {t.pairing.usbCard.noDevices}
                  </div>
                ) : (
                  usbBridge.usbDevices.map((dev) => {
                    const isBridged = usbBridge.bridgedSerials.includes(dev.serial);
                    const isReady = dev.state === "device";
                    return (
                      <div
                        key={dev.serial}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span dir="auto" className="text-[13px] font-medium text-fg">
                              {dev.model ?? t.pairing.usbCard.defaultName}
                            </span>
                            {isBridged ? (
                              <Badge variant="ok">
                                <CheckCircle2 className="size-3" />
                                {fmt(t.pairing.usbCard.bridgedBadge, { port })}
                              </Badge>
                            ) : isReady ? (
                              <Badge variant="neutral">{t.pairing.usbCard.authorizedBadge}</Badge>
                            ) : (
                              <Badge variant="warn">{dev.state}</Badge>
                            )}
                          </div>
                          <div
                            dir="ltr"
                            className="bidi-ltr mt-0.5 font-mono text-[11.5px] text-muted"
                          >
                            {dev.serial}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {isBridged ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={usbBusy}
                              onClick={() => void handleRemoveUsbBridge(dev.serial)}
                            >
                              {t.pairing.usbCard.removeBtn}
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="accent"
                              disabled={usbBusy || !isReady}
                              onClick={() => void handleBridgeUsbNow(dev.serial)}
                            >
                              {t.pairing.usbCard.bridgeBtn}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Bluetooth Mode Dedicated Setup Card */}
          {mode === "bluetooth" && (
            <div className="card-surface space-y-4 rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl border border-[var(--transport-bt-border)] bg-[var(--transport-bt-soft)] text-[var(--transport-bt-fg)]">
                    <Bluetooth className="size-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span dir="auto" className="text-[14px] font-semibold text-fg">
                        {bluetoothStatus?.adapterName ?? t.pairing.btCard.defaultAdapter}
                      </span>
                      {bluetoothStatus?.listening ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--transport-bt-border)] bg-[var(--transport-bt-soft)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--transport-bt-fg)]">
                          {t.pairing.btCard.listening}
                        </span>
                      ) : (
                        <Badge variant="warn">
                          {bluetoothStatus?.supported
                            ? t.pairing.btCard.notListening
                            : t.pairing.btCard.unsupported}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11.5px] text-muted">
                      <span dir="ltr" className="bidi-ltr">
                        {bluetoothStatus?.address ?? t.pairing.btCard.noAddress}
                      </span>
                      {bluetoothStatus?.address && <CopyButton value={bluetoothStatus.address} />}
                    </div>
                  </div>
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  disabled={btBusy}
                  onClick={() => void handleRefreshBt()}
                >
                  <RefreshCw className={cn(btBusy && "animate-spin")} />
                  {t.common.refresh}
                </Button>
              </div>

              {bluetoothStatus?.message && (
                <div className="flex items-center gap-2.5 rounded-xl border border-[var(--warn-border)] bg-warn-soft px-3.5 py-2.5 text-[12px] text-fg">
                  <AlertTriangle className="size-4 shrink-0 text-warn" />
                  <span>{bluetoothStatus.message}</span>
                </div>
              )}

              <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-canvas/60">
                {!bluetoothStatus || bluetoothStatus.pairedDevices.length === 0 ? (
                  <div className="px-4 py-4 text-[12.5px] text-muted">
                    {t.pairing.btCard.noDevices}
                  </div>
                ) : (
                  bluetoothStatus.pairedDevices.map((dev) => (
                    <div
                      key={dev.address}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div dir="auto" className="truncate text-[13px] font-medium text-fg">
                          {dev.name}
                        </div>
                        <div dir="ltr" className="bidi-ltr font-mono text-[11.5px] text-muted">
                          {dev.address}
                        </div>
                      </div>
                      <Badge variant={dev.connected ? "ok" : "neutral"}>
                        {dev.connected ? t.pairing.btCard.btConnected : t.pairing.btCard.btPaired}
                      </Badge>
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-xl border border-line bg-canvas/55 px-4 py-3 text-[12px] leading-relaxed text-muted">
                <span className="font-medium text-fg">{t.pairing.btCard.howToPrefix}</span>{" "}
                {t.pairing.btCard.howToBody}
              </div>
            </div>
          )}

          {/* Unified QR & Credentials Grid */}
          <div className="grid w-full gap-5 md:grid-cols-[260px_1fr]">
            {/* QR Card */}
            <div className="card-surface flex flex-col items-center rounded-2xl p-5">
              <div className="rounded-xl border border-line bg-white p-3.5 shadow-xs">
                <QRCodeSVG
                  value={qrPayload}
                  size={188}
                  level="M"
                  bgColor="#FFFFFF"
                  fgColor="#09090B"
                />
              </div>

              <div className="mt-4 flex flex-col items-center text-center">
                <div className="mb-1.5 flex items-center gap-2">
                  <SeamLogo size={20} />
                  <span dir="auto" className="text-[13px] font-medium text-fg">
                    {pairing?.deviceName ?? "Seam Desktop"}
                  </span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-muted">
                  {t.pairing.qrCard.caption}
                </p>
              </div>

              <div className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-canvas/70 px-2.5 py-1.5 text-[11px] text-muted">
                <Radio className="size-3 shrink-0 text-accent" />
                <span className="truncate">{t.pairing.qrCard.discoveryLabel}</span>
              </div>
            </div>

            {/* Manual Connection Details */}
            <div className="card-surface rounded-2xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-[13px] font-medium text-fg">
                  <Wifi className="size-3.5 text-muted" />
                  {t.pairing.detailsCard.title}
                </div>
                <span className="font-mono text-[11px] text-subtle">
                  {fmt(t.pairing.detailsCard.protocolVersion, {
                    v: pairing?.protocolVersion ?? 1,
                  })}
                </span>
              </div>

              <div className="divide-y divide-line">
                <FieldRow label={t.pairing.detailsCard.lanHost} value={pairing?.host ?? "127.0.0.1"} />
                {pairing && pairing.altHosts.length > 0 && (
                  <FieldRow
                    label={t.pairing.detailsCard.altIps}
                    value={pairing.altHosts.join(", ")}
                  />
                )}
                <FieldRow label={t.pairing.detailsCard.port} value={String(port)} />
                {pairing?.btAddress && (
                  <FieldRow label={t.pairing.detailsCard.btAddress} value={pairing.btAddress} />
                )}
                <FieldRow
                  label={t.pairing.detailsCard.token}
                  value={pairing?.token ?? "—"}
                  masked={maskToken}
                  revealTitle={t.pairing.detailsCard.revealToken}
                  hideTitle={t.pairing.detailsCard.hideToken}
                  onToggleMask={() => setMaskToken((v) => !v)}
                />
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-lg border border-line bg-canvas/60 px-3 py-2 text-[11.5px] text-muted">
                <ShieldCheck className="size-3.5 shrink-0 text-ok" />
                <span>{t.pairing.detailsCard.securityNote}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
