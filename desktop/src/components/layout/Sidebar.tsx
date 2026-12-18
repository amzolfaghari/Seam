import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { motion } from "framer-motion";
import {
  Bell,
  ClipboardList,
  FolderOpen,
  MessageSquare,
  MonitorSmartphone,
  Phone,
  QrCode,
  Settings as SettingsIcon,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Kbd } from "@/components/ui/tooltip";
import { useI18n } from "@/i18n/useI18n";
import { inTauri } from "@/lib/ipc";
import type { ViewId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "@/store/app";
import { DeviceCard } from "./DeviceCard";

interface NavEntry {
  id: ViewId;
  label: string;
  icon: LucideIcon;
  shortcut?: string;
}

function NavItem({
  entry,
  badge,
  liveDot,
  liveLabel,
}: {
  entry: NavEntry;
  badge?: number;
  liveDot?: boolean;
  liveLabel: string;
}) {
  const view = useApp((s) => s.view);
  const setView = useApp((s) => s.setView);
  const active = view === entry.id;
  const Icon = entry.icon;

  return (
    <button
      onClick={() => setView(entry.id)}
      className={cn(
        "group relative flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors",
        active ? "text-fg" : "text-muted hover:bg-hover hover:text-fg",
      )}
    >
      {active && (
        <motion.span
          layoutId="nav-active"
          className="absolute inset-0 rounded-md border border-line bg-active"
          transition={{ type: "spring", stiffness: 500, damping: 38 }}
        />
      )}
      <Icon
        className={cn("relative size-[15px] shrink-0", active && "text-accent")}
        strokeWidth={active ? 2 : 1.75}
      />
      <span className="relative flex-1 truncate text-start">{entry.label}</span>
      {liveDot && (
        <span className="relative inline-flex items-center gap-1 rounded-full border border-[var(--ok-border)] bg-ok-soft px-1.5 py-px text-[10px] font-medium text-ok">
          <span className="size-1.5 animate-pulse rounded-full bg-ok" />
          {liveLabel}
        </span>
      )}
      {!liveDot && !!badge && (
        <span className="relative min-w-[18px] rounded-full bg-accent-soft px-1.5 text-center font-mono text-[10.5px] leading-[17px] text-accent tabular">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
      {!liveDot && !badge && entry.shortcut && (
        <Kbd className="relative opacity-0 transition-opacity group-hover:opacity-100">
          {entry.shortcut}
        </Kbd>
      )}
    </button>
  );
}

export function Sidebar() {
  const { t } = useI18n();
  const notificationCount = useApp((s) => s.notifications.length);
  const unreadSmsCount = useApp((s) =>
    s.smsThreads.reduce((sum, th) => sum + (th.unreadCount > 0 ? 1 : 0), 0),
  );
  const activeFilesCount = useApp((s) =>
    s.fileTransfers.filter((f) => f.status === "queued" || f.status === "transferring").length,
  );
  const mirrorRunning = useApp((s) => s.scrcpyStatus.running);
  const activeCall = useApp((s) => s.activeCall);
  const [appVersion, setAppVersion] = useState("0.1.0");

  useEffect(() => {
    if (!inTauri()) return;
    getVersion()
      .then((v) => {
        if (v) setAppVersion(v);
      })
      .catch(() => {});
  }, []);

  const navPrimary: NavEntry[] = [
    { id: "pairing", label: t.nav.pairing, icon: QrCode, shortcut: "1" },
    { id: "calls", label: t.nav.calls, icon: Phone, shortcut: "2" },
    { id: "contacts", label: t.nav.contacts, icon: Users, shortcut: "3" },
    { id: "messages", label: t.nav.messages, icon: MessageSquare, shortcut: "4" },
    { id: "files", label: t.nav.files, icon: FolderOpen, shortcut: "5" },
    { id: "mirror", label: t.nav.mirror, icon: MonitorSmartphone, shortcut: "6" },
    { id: "notifications", label: t.nav.notifications, icon: Bell, shortcut: "7" },
    { id: "clipboard", label: t.nav.clipboard, icon: ClipboardList, shortcut: "8" },
  ];

  return (
    <aside className="flex h-full w-[240px] shrink-0 flex-col border-e border-line bg-sidebar">
      <div className="px-3 pt-3">
        <DeviceCard />
      </div>

      <nav className="mt-4 flex-1 space-y-0.5 overflow-y-auto px-3">
        {navPrimary.map((e) => (
          <NavItem
            key={e.id}
            entry={e}
            liveLabel={t.common.live}
            badge={
              e.id === "notifications"
                ? notificationCount
                : e.id === "messages"
                  ? unreadSmsCount
                  : e.id === "files"
                    ? activeFilesCount
                    : undefined
            }
            liveDot={
              (e.id === "mirror" && mirrorRunning) ||
              (e.id === "calls" && Boolean(activeCall)) ||
              (e.id === "files" && activeFilesCount > 0)
            }
          />
        ))}
      </nav>

      <div className="shrink-0 space-y-1 border-t border-line p-3">
        <NavItem
          entry={{ id: "settings", label: t.nav.settings, icon: SettingsIcon, shortcut: "," }}
          liveLabel={t.common.live}
        />
        <div
          dir="ltr"
          className="bidi-ltr px-2.5 pt-1 text-start font-mono text-[10.5px] text-subtle"
        >
          Seam v{appVersion}
        </div>
      </div>
    </aside>
  );
}
