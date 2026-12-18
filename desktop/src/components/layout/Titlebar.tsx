import { useEffect, useState, type MouseEvent } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Phone, PhoneOff, X } from "lucide-react";
import { SeamLogo } from "@/components/common/SeamLogo";
import { useI18n } from "@/i18n/useI18n";
import { api, inTauri } from "@/lib/ipc";
import { cn, formatCallDuration } from "@/lib/utils";
import { useApp } from "@/store/app";

function MaximizeIcon({ maximized }: { maximized: boolean }) {
  if (maximized) {
    return (
      <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.2">
        <rect x="1.6" y="3.4" width="6.8" height="6.8" rx="1" />
        <path d="M3.8 3.4V2.2c0-.5.4-.9.9-.9h5.1c.5 0 .9.4.9.9v5.1c0 .5-.4.9-.9.9H8.6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.2">
      <rect x="1.75" y="1.75" width="8.5" height="8.5" rx="1.2" />
    </svg>
  );
}

export function Titlebar() {
  const { t, fmt } = useI18n();
  const connection = useApp((s) => s.connection);
  const server = useApp((s) => s.server);
  const activeCall = useApp((s) => s.activeCall);
  const minimizeToTray = useApp((s) => s.settings?.minimizeToTray ?? true);
  const setView = useApp((s) => s.setView);
  const [maximized, setMaximized] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    if (!activeCall || activeCall.state === "idle") return;
    setNowTick(Date.now());
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeCall]);

  useEffect(() => {
    if (!inTauri()) return;
    const win = getCurrentWindow();
    let mounted = true;

    const syncMax = () => {
      win
        .isMaximized()
        .then((m) => {
          if (mounted) setMaximized(m);
        })
        .catch(() => {});
    };
    syncMax();

    const unlistenPromise = win.onResized(() => syncMax());
    return () => {
      mounted = false;
      void unlistenPromise.then((un) => un());
    };
  }, []);

  const handleDragMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (!inTauri() || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button")) return;

    const win = getCurrentWindow();
    if (e.detail === 2) {
      void win.toggleMaximize().then(() => win.isMaximized().then(setMaximized)).catch(() => {});
    } else if (e.detail === 1) {
      void win.startDragging().catch(() => {});
    }
  };

  const handleMinimize = () => {
    if (!inTauri()) return;
    void getCurrentWindow().minimize().catch(() => {});
  };

  const handleToggleMaximize = () => {
    if (!inTauri()) return;
    const win = getCurrentWindow();
    void win
      .toggleMaximize()
      .then(() => win.isMaximized().then(setMaximized))
      .catch(() => {});
  };

  const handleClose = () => {
    if (!inTauri()) return;
    api.closeMainWindow().catch(() => {
      const win = getCurrentWindow();
      if (minimizeToTray) {
        void win.hide();
      } else {
        void win.close();
      }
    });
  };

  const battery = connection.deviceStatus?.battery;

  return (
    <header
      data-tauri-drag-region
      onMouseDown={handleDragMouseDown}
      className="flex h-[38px] w-full shrink-0 items-center justify-between border-b border-line bg-canvas ps-3 select-none"
    >
      {/* Brand + Wordmark + Live Connection Pill */}
      <div className="flex min-w-0 items-center gap-2.5" data-tauri-drag-region>
        <div className="flex items-center gap-2" data-tauri-drag-region>
          <SeamLogo size={20} />
          <span
            data-tauri-drag-region
            className="text-[13px] font-semibold tracking-[-0.02em] text-fg"
          >
            Seam
          </span>
        </div>

        <span className="h-3.5 w-px bg-line" aria-hidden />

        <button
          type="button"
          onClick={() => setView("pairing")}
          title={t.titlebar.connectionTooltip}
          className={cn(
            "inline-flex h-[22px] max-w-[230px] items-center gap-1.5 rounded-full border px-2 text-[11px] font-medium transition-colors",
            connection.connected
              ? "border-[var(--ok-border)] bg-ok-soft text-ok hover:border-[var(--ok-solid)]"
              : "border-line bg-[var(--bg-subtle)] text-muted hover:border-line-strong hover:text-fg",
          )}
        >
          <span
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              connection.connected
                ? "bg-ok"
                : server?.running
                  ? "bg-accent"
                  : "bg-subtle",
            )}
          />
          <span dir="auto" className="truncate">
            {connection.connected
              ? (connection.device?.name ?? t.common.connected)
              : server?.running
                ? fmt(t.titlebar.readyPort, { port: server.port })
                : t.common.offline}
          </span>
          {connection.connected && battery && (
            <span dir="ltr" className="bidi-ltr shrink-0 font-mono text-[10.5px] text-ok tabular">
              · {battery.level}%
            </span>
          )}
        </button>

        {activeCall && activeCall.state !== "idle" && (
          <div className="inline-flex h-[24px] max-w-[260px] items-center gap-1 rounded-full border border-[var(--ok-border)] bg-ok-soft ps-2 pe-1 text-[11px] font-medium text-ok">
            <button
              type="button"
              onClick={() => setView("calls")}
              className="flex min-w-0 items-center gap-1.5 text-start hover:opacity-85"
              title={t.titlebar.openCallsTooltip}
            >
              <Phone className="size-3 shrink-0 text-ok" />
              <span dir="auto" className="truncate text-fg">
                {activeCall.contactName || activeCall.phoneNumber || t.titlebar.unknownCaller}
              </span>
              <span dir="ltr" className="bidi-ltr shrink-0 font-mono text-[10.5px] text-ok tabular">
                {activeCall.state === "ringing"
                  ? t.titlebar.incoming
                  : activeCall.state === "dialing"
                    ? t.titlebar.dialing
                    : formatCallDuration(
                        Math.max(
                          0,
                          Math.floor(
                            (nowTick - (activeCall.connectedAt ?? activeCall.startedAt)) / 1000,
                          ),
                        ),
                      )}
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                void api.calls
                  .sendAction(activeCall.state === "ringing" ? "reject" : "end")
                  .catch(() => {})
              }
              title={activeCall.state === "ringing" ? t.titlebar.rejectCall : t.titlebar.endCall}
              className="ms-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger transition-colors hover:bg-[var(--danger-solid)] hover:text-white"
            >
              <PhoneOff className="size-2.5" />
            </button>
          </div>
        )}
      </div>

      {/* Middle: Full Draggable Canvas */}
      <div
        data-tauri-drag-region
        className="h-full min-w-[64px] flex-1 cursor-default"
        aria-hidden
      />

      {/* Window Controls */}
      <div className="flex h-full shrink-0 items-stretch">
        <button
          type="button"
          onClick={handleMinimize}
          aria-label={t.titlebar.minimize}
          title={t.titlebar.minimize}
          className="flex w-11 items-center justify-center text-muted transition-colors hover:bg-hover hover:text-fg"
        >
          <Minus className="size-3.5" strokeWidth={1.6} />
        </button>

        <button
          type="button"
          onClick={handleToggleMaximize}
          aria-label={maximized ? t.titlebar.restore : t.titlebar.maximize}
          title={maximized ? t.titlebar.restore : t.titlebar.maximize}
          className="flex w-11 items-center justify-center text-muted transition-colors hover:bg-hover hover:text-fg"
        >
          <MaximizeIcon maximized={maximized} />
        </button>

        <button
          type="button"
          onClick={handleClose}
          aria-label={minimizeToTray ? t.titlebar.minimizeToTray : t.titlebar.quitApp}
          title={minimizeToTray ? t.titlebar.minimizeToTray : t.titlebar.quitApp}
          className="flex w-11 items-center justify-center text-muted transition-colors hover:bg-[#E11D48] hover:text-white"
        >
          <X className="size-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </header>
  );
}
