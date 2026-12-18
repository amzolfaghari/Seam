import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Clipboard as ClipboardIcon,
  Laptop,
  Send,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { CopyButton } from "@/components/common/CopyButton";
import { EmojiText } from "@/components/common/EmojiText";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { useNow } from "@/hooks/useNow";
import { useI18n } from "@/i18n/useI18n";
import { api } from "@/lib/ipc";
import { DEFAULT_SETTINGS } from "@/lib/types";
import { clockTime, timeAgo } from "@/lib/utils";
import { useApp } from "@/store/app";

export function ClipboardView() {
  const { lang, t, err } = useI18n();
  const entries = useApp((s) => s.clipboard);
  const clearClipboard = useApp((s) => s.clearClipboard);
  const removeClipboard = useApp((s) => s.removeClipboard);
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const connected = useApp((s) => s.connection.connected);
  const toast = useApp((s) => s.toast);
  const now = useNow();

  const [draft, setDraft] = useState("");
  const [pushingId, setPushingId] = useState<string | null>(null);
  const syncEnabled = settings?.clipboardSync ?? true;

  const toggleSync = async (checked: boolean) => {
    const base = settings ?? DEFAULT_SETTINGS;
    const next = { ...base, clipboardSync: checked };
    setSettings(next);
    try {
      const saved = await api.updateSettings(next);
      setSettings(saved);
    } catch (e) {
      toast("error", err(e));
    }
  };

  const sendToPhone = async (text: string, id: string) => {
    if (!text.trim()) return;
    setPushingId(id);
    try {
      await api.pushClipboard(text);
      toast("success", t.clipboard.sentToast);
      if (id === "draft") setDraft("");
    } catch (e) {
      toast("error", err(e));
    } finally {
      setPushingId(null);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={t.clipboard.title}
        description={t.clipboard.description}
        actions={
          <div className="flex items-center gap-3">
            <label className="card-surface flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-1.5">
              <span className="text-[12.5px] font-medium text-fg">
                {t.clipboard.autoSyncToggle}
              </span>
              <Switch checked={syncEnabled} onCheckedChange={(v) => void toggleSync(v)} />
            </label>
            <Button variant="ghost" size="sm" disabled={entries.length === 0} onClick={clearClipboard}>
              <Trash2 />
              {t.common.clear}
            </Button>
          </div>
        }
      >
        <div className="flex max-w-2xl items-center gap-2">
          <div className="flex flex-1 items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1 focus-within:border-[var(--accent-primary)]/45 focus-within:ring-[3px] focus-within:ring-[var(--accent-primary)]/10">
            <input
              dir="auto"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && draft.trim()) {
                  e.preventDefault();
                  void sendToPhone(draft, "draft");
                }
              }}
              placeholder={t.clipboard.inputPlaceholder}
              className="h-7 min-w-0 flex-1 bg-transparent text-[13px] text-fg outline-none placeholder:text-subtle"
            />
          </div>
          <Button
            variant="secondary"
            disabled={!draft.trim() || !connected || pushingId === "draft"}
            onClick={() => void sendToPhone(draft, "draft")}
          >
            <Send />
            {t.clipboard.sendToPhone}
          </Button>
        </div>
      </PageHeader>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-8 pt-5 pb-8">
        {entries.length === 0 ? (
          <EmptyState
            icon={ClipboardIcon}
            title={t.clipboard.emptyTitle}
            description={t.clipboard.emptyDesc}
          />
        ) : (
          <div className="mx-auto w-full max-w-3xl">
            <AnimatePresence initial={false} mode="popLayout">
              {entries.map((item) => {
                const isPhone = item.source === "phone";
                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 32, transition: { duration: 0.18 } }}
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                    className="card-surface group mb-2 rounded-xl px-4 py-3 transition-colors hover:border-line-strong"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2 text-[11.5px] text-muted">
                        <Badge variant={isPhone ? "accent" : "neutral"}>
                          {isPhone ? <Smartphone /> : <Laptop />}
                          {isPhone ? t.common.phone : t.common.pc}
                        </Badge>
                        {item.synced && (
                          <span className="text-[11px] text-ok">{t.clipboard.syncedTag}</span>
                        )}
                        <span className="text-subtle">·</span>
                        <Tooltip
                          content={new Date(item.ts).toLocaleString(lang === "fa" ? "fa-IR" : undefined)}
                        >
                          <span className="tabular">{timeAgo(item.ts, now, lang)}</span>
                        </Tooltip>
                        <span dir="ltr" className="bidi-ltr font-mono text-[10.5px] text-subtle tabular">
                          ({clockTime(item.ts, lang)})
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <CopyButton value={item.text} label={t.common.copy} variant="ghost" />
                        <Tooltip
                          content={
                            connected
                              ? t.clipboard.sendEntryTooltip
                              : t.clipboard.connectFirstTooltip
                          }
                        >
                          <span>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={!connected || pushingId === item.id}
                              onClick={() => void sendToPhone(item.text, item.id)}
                            >
                              <ArrowUpRight />
                              {t.clipboard.sendToPhone}
                            </Button>
                          </span>
                        </Tooltip>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t.clipboard.removeAria}
                          className="opacity-0 transition-opacity group-hover:opacity-100"
                          onClick={() => removeClipboard(item.id)}
                        >
                          <X />
                        </Button>
                      </div>
                    </div>

                    <p
                      dir="auto"
                      className="selectable mt-2 line-clamp-4 rounded-lg border border-line bg-canvas/70 px-3 py-2 text-[13px] leading-relaxed break-words whitespace-pre-wrap text-fg"
                    >
                      <EmojiText text={item.text} />
                    </p>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
