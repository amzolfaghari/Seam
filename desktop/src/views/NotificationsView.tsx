import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { BellOff, Search, SearchX, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { NotificationCard } from "@/components/notifications/NotificationCard";
import { OtpBanner } from "@/components/notifications/OtpBanner";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/tooltip";
import { useNow } from "@/hooks/useNow";
import { useI18n } from "@/i18n/useI18n";
import { useApp } from "@/store/app";

export function NotificationsView() {
  const { t, fmt } = useI18n();
  const notifications = useApp((s) => s.notifications);
  const clear = useApp((s) => s.clearNotifications);
  const connected = useApp((s) => s.connection.connected);
  const setView = useApp((s) => s.setView);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const now = useNow();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "f" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return notifications;
    return notifications.filter((n) =>
      [n.appName, n.title, n.text, n.bigText ?? "", n.otp ?? ""].some((f) =>
        f.toLowerCase().includes(q),
      ),
    );
  }, [notifications, query]);

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={t.notifications.title}
        description={
          notifications.length > 0
            ? fmt(t.notifications.countSubtitle, { count: notifications.length })
            : t.notifications.emptySubtitle
        }
        actions={
          <Button variant="ghost" size="sm" disabled={notifications.length === 0} onClick={clear}>
            <Trash2 />
            {t.common.clearAll}
          </Button>
        }
      >
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute top-1/2 start-2.5 size-3.5 -translate-y-1/2 text-subtle" />
          <input
            ref={searchRef}
            dir="auto"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && (setQuery(""), e.currentTarget.blur())}
            placeholder={t.notifications.searchPlaceholder}
            className="h-8 w-full rounded-md border border-line bg-surface ps-8 pe-9 text-[13px] text-fg outline-none placeholder:text-subtle hover:border-line-strong focus:border-[var(--accent-primary)]/45 focus:ring-[3px] focus:ring-[var(--accent-primary)]/10"
          />
          <Kbd className="absolute top-1/2 end-2 -translate-y-1/2">/</Kbd>
        </div>
      </PageHeader>

      <OtpBanner />

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-8 pt-5 pb-8">
        {notifications.length === 0 ? (
          <EmptyState
            icon={BellOff}
            title={
              connected ? t.notifications.emptyConnectedTitle : t.notifications.emptyOfflineTitle
            }
            description={
              connected ? t.notifications.emptyConnectedDesc : t.notifications.emptyOfflineDesc
            }
            action={
              !connected && (
                <Button variant="secondary" onClick={() => setView("pairing")}>
                  {t.notifications.pairPhoneBtn}
                </Button>
              )
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title={t.notifications.noMatchesTitle}
            description={fmt(t.notifications.noMatchesDesc, { query })}
          />
        ) : (
          <div className="mx-auto w-full max-w-3xl">
            <AnimatePresence initial={false} mode="popLayout">
              {filtered.map((n) => (
                <NotificationCard key={n.key} notification={n} now={now} />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
