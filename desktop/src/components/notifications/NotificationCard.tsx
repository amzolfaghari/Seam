import { forwardRef, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, CornerDownLeft, KeyRound, Loader2, Reply, X } from "lucide-react";
import { AppIcon } from "@/components/common/AppIcon";
import { CopyButton } from "@/components/common/CopyButton";
import { EmojiText } from "@/components/common/EmojiText";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { useI18n } from "@/i18n/useI18n";
import { api } from "@/lib/ipc";
import type { PhoneNotification } from "@/lib/types";
import { clockTime, cn, timeAgo } from "@/lib/utils";
import { useApp } from "@/store/app";

interface Props {
  notification: PhoneNotification;
  now: number;
}

export const NotificationCard = forwardRef<HTMLDivElement, Props>(({ notification: n, now }, ref) => {
  const { lang, t, fmt, err } = useI18n();
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const removeNotification = useApp((s) => s.removeNotification);
  const toast = useApp((s) => s.toast);
  const body = n.bigText || n.text;

  const dismiss = () => {
    removeNotification(n.key);
    api.dismissNotification(n.key).catch(() => {
      /* phone offline — local dismissal is still fine */
    });
  };

  const send = async () => {
    const text = reply.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await api.sendReply(n.key, text);
      setReply("");
      setReplying(false);
      toast("success", fmt(t.notifications.replySentToast, { target: n.title || n.appName }));
    } catch (e) {
      toast("error", err(e));
    } finally {
      setSending(false);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    } else if (e.key === "Escape") {
      setReplying(false);
    }
  };

  return (
    <motion.div
      ref={ref}
      layout
      initial={{ opacity: 0, y: -6, scale: 0.995 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{
        opacity: 0,
        x: 40,
        height: 0,
        marginBottom: 0,
        paddingTop: 0,
        paddingBottom: 0,
        transition: { duration: 0.22 },
      }}
      transition={{ type: "spring", stiffness: 420, damping: 36 }}
      className={cn(
        "card-surface group relative mb-2 overflow-hidden rounded-xl px-4 py-3.5 transition-colors",
        n.otp ? "border-[var(--accent-border)]" : "hover:border-line-strong",
      )}
    >
      <div className="flex gap-3.5">
        <AppIcon appName={n.appName} iconBase64={n.iconBase64} className="mt-0.5" />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[11.5px] text-muted">
            <span dir="auto" className="truncate font-medium text-fg">
              <EmojiText text={n.appName} />
            </span>
            {n.subText && (
              <>
                <span className="text-subtle">·</span>
                <span dir="auto" className="truncate">
                  <EmojiText text={n.subText} />
                </span>
              </>
            )}
            <span className="text-subtle">·</span>
            <Tooltip content={new Date(n.postedAt || n.receivedAt).toLocaleString(lang === "fa" ? "fa-IR" : undefined)}>
              <span className="shrink-0 tabular">{timeAgo(n.postedAt || n.receivedAt, now, lang)}</span>
            </Tooltip>
          </div>

          {n.title && (
            <div dir="auto" className="selectable mt-1 truncate text-[13.5px] font-medium text-fg">
              <EmojiText text={n.title} />
            </div>
          )}
          {body && (
            <p
              dir="auto"
              className="selectable mt-0.5 line-clamp-4 text-[13px] leading-relaxed break-words whitespace-pre-line text-muted"
            >
              <EmojiText text={body} />
            </p>
          )}

          {n.otp && (
            <div className="mt-2.5 inline-flex items-center gap-2 rounded-lg border border-[var(--accent-border)] bg-accent-soft py-1 ps-2.5 pe-1">
              <KeyRound className="size-3.5 text-accent" />
              <span
                dir="ltr"
                className="bidi-ltr selectable font-mono text-[14px] font-medium tracking-[0.18em] text-fg tabular"
              >
                {n.otp}
              </span>
              <CopyButton value={n.otp} size="icon-sm" className="text-accent hover:text-fg" />
            </div>
          )}

          {n.lastReply && (
            <div className="mt-2 flex items-center gap-1.5 text-[12px] text-ok">
              <Check className="size-3.5 shrink-0" />
              <span className="shrink-0 font-medium">{t.notifications.repliedLabel}</span>
              <span dir="auto" className="selectable truncate text-muted">
                <EmojiText text={n.lastReply.text} />
              </span>
            </div>
          )}

          <AnimatePresence initial={false}>
            {replying && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18 }}
                onAnimationComplete={() => inputRef.current?.focus()}
                className="overflow-hidden"
              >
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-canvas/80 py-1 ps-3 pe-1 focus-within:border-[var(--accent-primary)]/45 focus-within:ring-[3px] focus-within:ring-[var(--accent-primary)]/10">
                  <input
                    ref={inputRef}
                    dir="auto"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    onKeyDown={onKey}
                    placeholder={fmt(t.notifications.replyPlaceholder, {
                      target: n.title || n.appName,
                    })}
                    className="h-7 min-w-0 flex-1 bg-transparent text-[13px] text-fg outline-none placeholder:text-subtle"
                  />
                  <Button size="sm" variant="primary" disabled={!reply.trim() || sending} onClick={() => void send()}>
                    {sending ? <Loader2 className="animate-spin" /> : <CornerDownLeft />}
                    {t.common.send}
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1">
          <span dir="ltr" className="bidi-ltr font-mono text-[10.5px] text-subtle tabular">
            {clockTime(n.postedAt || n.receivedAt, lang)}
          </span>
          <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
            {n.canReply && (
              <Tooltip content={t.notifications.replyBtn}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t.notifications.replyBtn}
                  className={cn(replying && "bg-active text-fg")}
                  onClick={() => setReplying((v) => !v)}
                >
                  <Reply />
                </Button>
              </Tooltip>
            )}
            <Tooltip content={t.notifications.dismissOnPhone}>
              <Button size="icon-sm" variant="ghost" aria-label={t.notifications.dismissAria} onClick={dismiss}>
                <X />
              </Button>
            </Tooltip>
          </div>
        </div>
      </div>
    </motion.div>
  );
});
NotificationCard.displayName = "NotificationCard";
