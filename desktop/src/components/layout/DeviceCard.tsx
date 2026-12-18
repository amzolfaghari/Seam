import { AnimatePresence, motion } from "framer-motion";
import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Bluetooth,
  Cable,
  Signal,
  Smartphone,
  Usb,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useI18n } from "@/i18n/useI18n";
import type { ActiveTransport, DeviceStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "@/store/app";

function batteryTone(level: number, charging: boolean) {
  if (charging) return { bar: "bg-ok", text: "text-ok" };
  if (level <= 20) return { bar: "bg-warn", text: "text-warn" };
  return { bar: "bg-muted", text: "text-fg" };
}

function BatteryIcon({ level, charging }: { level: number; charging: boolean }) {
  const cls = "size-3.5";
  if (charging) return <BatteryCharging className={cn(cls, "text-ok")} />;
  if (level <= 20) return <BatteryLow className={cn(cls, "text-warn")} />;
  if (level <= 60) return <BatteryMedium className={cn(cls, "text-muted")} />;
  return <BatteryFull className={cn(cls, "text-muted")} />;
}

function NetworkBadge({ status }: { status: DeviceStatus | null }) {
  const { t, fmt } = useI18n();
  const net = status?.network;
  if (!net) return null;
  const label =
    net.type === "wifi"
      ? (net.ssid ?? t.deviceCard.wifi)
      : net.type === "cellular"
        ? t.deviceCard.cellular
        : net.type === "ethernet"
          ? t.deviceCard.ethernet
          : t.deviceCard.offline;
  const Icon =
    net.type === "wifi"
      ? Wifi
      : net.type === "cellular"
        ? Signal
        : net.type === "ethernet"
          ? Cable
          : WifiOff;
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-[5px] border border-line bg-[var(--bg-subtle)] px-1.5 py-[2px] text-[10.5px] text-muted">
      <Icon className="size-3 shrink-0" />
      <span dir="auto" className="truncate">
        {label}
      </span>
      {typeof net.signal === "number" && (
        <span
          className="ms-0.5 flex items-end gap-[1.5px]"
          aria-label={fmt(t.deviceCard.signalAria, { signal: net.signal })}
        >
          {[1, 2, 3, 4].map((b) => (
            <span
              key={b}
              className={cn(
                "w-[2px] rounded-full",
                b <= (net.signal ?? 0) ? "bg-muted" : "bg-[var(--bg-progress-track)]",
              )}
              style={{ height: 2 + b * 2 }}
            />
          ))}
        </span>
      )}
    </span>
  );
}

function TransportPill({ transport }: { transport: ActiveTransport | null }) {
  const { t } = useI18n();
  if (!transport) return null;
  if (transport === "usb") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--transport-usb-border)] bg-[var(--transport-usb-soft)] px-1.5 py-[1px] text-[10px] font-medium text-[var(--transport-usb-fg)]">
        <Usb className="size-2.5 shrink-0" />
        {t.deviceCard.usb}
      </span>
    );
  }
  if (transport === "bluetooth") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--transport-bt-border)] bg-[var(--transport-bt-soft)] px-1.5 py-[1px] text-[10px] font-medium text-[var(--transport-bt-fg)]">
        <Bluetooth className="size-2.5 shrink-0" />
        {t.deviceCard.bluetooth}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--transport-wifi-border)] bg-[var(--transport-wifi-soft)] px-1.5 py-[1px] text-[10px] font-medium text-[var(--transport-wifi-fg)]">
      <Wifi className="size-2.5 shrink-0" />
      {t.deviceCard.wifi}
    </span>
  );
}

export function DeviceCard() {
  const { t } = useI18n();
  const connection = useApp((s) => s.connection);
  const setView = useApp((s) => s.setView);
  const { connected, device, deviceStatus, activeTransport } = connection;
  const battery = deviceStatus?.battery;

  return (
    <button
      onClick={() => setView("pairing")}
      className="card-surface group relative w-full overflow-hidden rounded-xl p-3 text-start transition-colors hover:border-line-strong"
    >
      {connected && (
        <div className="pointer-events-none absolute -top-10 -end-10 size-24 rounded-full bg-ok-soft blur-2xl" />
      )}
      <div className="flex items-center gap-2.5">
        <div
          className={cn(
            "relative flex size-9 shrink-0 items-center justify-center rounded-lg border",
            connected ? "border-line-strong bg-elevated" : "border-line bg-canvas",
          )}
        >
          <Smartphone
            className={cn("size-4", connected ? "text-fg" : "text-subtle")}
            strokeWidth={1.75}
          />
          <span className="absolute -end-[3px] -bottom-[3px] flex size-2.5">
            {connected && (
              <span className="absolute inset-0 animate-pulse-ring rounded-full bg-ok" />
            )}
            <span
              className={cn(
                "relative size-2.5 rounded-full border-2 border-surface",
                connected ? "bg-ok" : "bg-subtle",
              )}
            />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div dir="auto" className="truncate text-[13px] font-medium text-fg">
            {device?.name ?? t.deviceCard.noDevice}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
            {connected ? (
              <>
                <span className="text-ok">{t.deviceCard.connected}</span>
                <TransportPill transport={activeTransport} />
              </>
            ) : (
              <span>{t.deviceCard.waitingForPhone}</span>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {connected && battery && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="mt-3 space-y-2 border-t border-line pt-3">
              <div className="flex items-center gap-2">
                <BatteryIcon level={battery.level} charging={battery.charging} />
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--bg-progress-track)]">
                  <motion.div
                    className={cn(
                      "h-full rounded-full",
                      batteryTone(battery.level, battery.charging).bar,
                    )}
                    initial={false}
                    animate={{ width: `${battery.level}%` }}
                    transition={{ type: "spring", stiffness: 120, damping: 20 }}
                  />
                </div>
                <span
                  dir="ltr"
                  className={cn(
                    "bidi-ltr w-8 text-end font-mono text-[11px] tabular",
                    batteryTone(battery.level, battery.charging).text,
                  )}
                >
                  {battery.level}%
                </span>
              </div>
              <NetworkBadge status={deviceStatus} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </button>
  );
}
