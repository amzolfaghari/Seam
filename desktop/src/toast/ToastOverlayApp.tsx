import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  BellOff,
  Check,
  ChevronLeft,
  ChevronRight,
  Clipboard as ClipboardIcon,
  Copy,
  CornerDownLeft,
  ExternalLink,
  FileCheck2,
  FolderOpen,
  KeyRound,
  Loader2,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  PhoneOutgoing,
  Reply,
  Trash2,
  X,
} from "lucide-react";
import { AppIcon } from "@/components/common/AppIcon";
import { EmojiText } from "@/components/common/EmojiText";
import { SeamLogo } from "@/components/common/SeamLogo";
import { getDictionary, interpolate, translateBackendError } from "@/i18n/useI18n";
import { api, copyText, on } from "@/lib/ipc";
import {
  normalizeLanguage,
  normalizeTheme,
  readCachedLanguage,
  readCachedTheme,
  useSystemThemeSync,
  type AppLanguage,
  type ThemeMode,
} from "@/lib/theme";
import type { CallStateEvent, PhoneNotification } from "@/lib/types";
import { clockTime, cn, formatCallDuration, hueFor } from "@/lib/utils";

const DEFAULT_DURATION_SECS = 5;
const TICK_INTERVAL_MS = 50;
const REPLY_COOLDOWN_MS = 8_000;
const HOVER_MOUNT_GRACE_MS = 220;

interface EndedCallBanner {
  call: CallStateEvent;
  durationSec: number | null;
}

function CallerAvatar({ call }: { call: CallStateEvent }) {
  const label = call.contactName || call.phoneNumber || "?";
  const initials = label
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  const hue = hueFor(label);

  if (call.photoBase64) {
    return (
      <img
        src={`data:image/jpeg;base64,${call.photoBase64}`}
        alt={label}
        className="size-10 shrink-0 rounded-full border border-line-strong object-cover"
      />
    );
  }
  return (
    <div
      style={{
        backgroundColor: `hsl(${hue} 62% 48% / var(--monogram-bg-a))`,
        borderColor: `hsl(${hue} 68% 55% / var(--monogram-border-a))`,
        color: `hsl(${hue} 78% var(--monogram-fg-l))`,
      }}
      className="flex size-10 shrink-0 items-center justify-center rounded-full border text-[13px] font-semibold"
    >
      {initials || <Phone className="size-4" />}
    </div>
  );
}

interface RecentReplyRecord {
  reply: string;
  body: string;
  ts: number;
}

/**
 * Opaque frameless floating notification, clipboard, file & call popup (`toast-overlay`).
 *
 * - Renders onto a solid semantic `--bg-toast` 100vw × 100vh canvas (`#0E0E12` dark / `#FFFFFF` light)
 *   with zero `backdrop-filter` and zero CSS `transform`/`will-change` animations
 *   to prevent WebKit2GTK Wayland/NVIDIA partial-repaint glitches on hover.
 */
export function ToastOverlayApp() {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => readCachedTheme());
  const [language, setLanguage] = useState<AppLanguage>(() => readCachedLanguage());
  useSystemThemeSync(themeMode, language);

  const t = getDictionary(language);
  const isRtl = language === "fa";

  const [queue, setQueue] = useState<PhoneNotification[]>([]);
  const [index, setIndex] = useState(0);
  const [durationSecs, setDurationSecs] = useState(DEFAULT_DURATION_SECS);
  const [isHovered, setIsHovered] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [sentDone, setSentDone] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [otpCopied, setOtpCopied] = useState(false);
  const [clipboardCopied, setClipboardCopied] = useState(false);
  const [progressPct, setProgressPct] = useState(100);

  const [liveCall, setLiveCall] = useState<CallStateEvent | null>(null);
  const [endedCall, setEndedCall] = useState<EndedCallBanner | null>(null);
  const [callSilenced, setCallSilenced] = useState(false);
  const [callBusy, setCallBusy] = useState(false);
  const [callNow, setCallNow] = useState(() => Date.now());

  const contentRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const localReplyKeyRef = useRef<string | null>(null);
  const recentRepliesRef = useRef<Map<string, RecentReplyRecord>>(new Map());
  const mountedAtRef = useRef<number>(performance.now());
  const lastHeightRef = useRef<number>(0);
  const liveCallRef = useRef<CallStateEvent | null>(null);
  const endedCallRef = useRef<EndedCallBanner | null>(null);
  const endedTimerRef = useRef<number | null>(null);
  const languageRef = useRef<AppLanguage>(language);
  liveCallRef.current = liveCall;
  endedCallRef.current = endedCall;
  languageRef.current = language;

  const hideIfEverythingIdle = useCallback((queueLen: number) => {
    if (queueLen === 0 && !liveCallRef.current && !endedCallRef.current) {
      void api.hideToastWindow().catch(() => {});
    }
  }, []);

  const active = queue[index] ?? queue[0] ?? null;
  const activeKey = active?.key ?? null;
  const instanceId = active ? `${active.key}::${active.receivedAt}` : null;

  const isReplying = replyOpen || sending;
  const isPaused = isHovered || isReplying;
  const isHoveredRef = useRef(false);
  const isReplyingRef = useRef(isReplying);
  isReplyingRef.current = isReplying;

  const durationMsRef = useRef(durationSecs * 1000);
  durationMsRef.current = Math.max(2000, durationSecs * 1000);

  const activeDurationOverrideMs = active?.toastDurationMs ?? null;
  const remainingMsRef = useRef(durationMsRef.current);
  const lastTickRef = useRef<number>(performance.now());

  const setHoverState = useCallback((hovered: boolean) => {
    isHoveredRef.current = hovered;
    lastTickRef.current = performance.now();
    setIsHovered(hovered);
  }, []);

  const filterQueueAgainstCooldown = useCallback((items: PhoneNotification[]): PhoneNotification[] => {
    const now = Date.now();
    const map = recentRepliesRef.current;
    for (const [k, rec] of map.entries()) {
      if (now - rec.ts > REPLY_COOLDOWN_MS * 2) {
        map.delete(k);
      }
    }
    return items.filter((item) => {
      if (item.toastKind === "clipboard" || item.toastKind === "file") return true;
      const rec = map.get(item.key);
      if (!rec || now - rec.ts > REPLY_COOLDOWN_MS) return true;
      const body = (item.bigText || item.text || "").trim();
      return !(
        body.length === 0 ||
        body === rec.reply ||
        body.endsWith(rec.reply) ||
        (rec.body.length > 0 && body === rec.body)
      );
    });
  }, []);

  const closePopupOnly = useCallback(
    async (key: string) => {
      try {
        const remaining = filterQueueAgainstCooldown(await api.dismissToastOnly(key));
        setQueue(remaining);
        hideIfEverythingIdle(remaining.length);
      } catch {
        setQueue((prev) => {
          const next = prev.filter((item) => item.key !== key);
          hideIfEverythingIdle(next.length);
          return next;
        });
      }
    },
    [filterQueueAgainstCooldown, hideIfEverythingIdle],
  );

  const closePopupOnlyRef = useRef(closePopupOnly);
  closePopupOnlyRef.current = closePopupOnly;

  // Hydrate initial queue + settings + active call and subscribe to live backend events
  useEffect(() => {
    api
      .getSettings()
      .then((s) => {
        if (s.toastDurationSecs >= 2) {
          setDurationSecs(s.toastDurationSecs);
        }
        setThemeMode(normalizeTheme(s.theme));
        setLanguage(normalizeLanguage(s.language));
      })
      .catch(() => {});

    Promise.all([
      api.getToastQueue().catch(() => [] as PhoneNotification[]),
      api.calls.getActiveCall().catch(() => null),
    ]).then(([q, activeCall]) => {
      const filtered = filterQueueAgainstCooldown(q);
      const hasCall = Boolean(activeCall && activeCall.state !== "idle");
      liveCallRef.current = hasCall ? activeCall : null;
      setLiveCall(hasCall ? activeCall : null);
      setQueue(filtered);
      setIndex(0);
      if (filtered.length === 0 && !hasCall && !endedCallRef.current) {
        void api.hideToastWindow().catch(() => {});
      }
    });

    const unlisteners = [
      on("settings_changed", (s) => {
        if (s.toastDurationSecs >= 2) {
          setDurationSecs(s.toastDurationSecs);
        }
        setThemeMode(normalizeTheme(s.theme));
        setLanguage(normalizeLanguage(s.language));
      }),
      on("toast_queue_updated", (next) => {
        const filtered = filterQueueAgainstCooldown(next);
        setQueue(filtered);
        setIndex((prev) => (filtered.length === 0 ? 0 : Math.min(prev, filtered.length - 1)));
        hideIfEverythingIdle(filtered.length);
      }),
      on("notification_removed", ({ key }) => {
        setQueue((prev) => {
          const next = prev.filter((item) => item.key !== key);
          hideIfEverythingIdle(next.length);
          return next;
        });
      }),
      on("notification_replied", ({ key }) => {
        if (localReplyKeyRef.current === key) return;
        setQueue((prev) => {
          const next = prev.filter((item) => item.key !== key);
          hideIfEverythingIdle(next.length);
          return next;
        });
      }),
      on("call_state_changed", (call) => {
        if (call.state === "idle") {
          const prevCall = liveCallRef.current;
          liveCallRef.current = null;
          setLiveCall(null);
          setCallSilenced(false);
          setCallBusy(false);

          if (prevCall) {
            const connectedStart = prevCall.connectedAt ?? call.connectedAt;
            const durationSec = connectedStart
              ? Math.max(0, Math.floor((Date.now() - connectedStart) / 1000))
              : null;
            const banner = { call: prevCall, durationSec };
            endedCallRef.current = banner;
            setEndedCall(banner);
            if (endedTimerRef.current !== null) {
              window.clearTimeout(endedTimerRef.current);
            }
            endedTimerRef.current = window.setTimeout(() => {
              endedTimerRef.current = null;
              endedCallRef.current = null;
              setEndedCall(null);
              setQueue((currentQ) => {
                if (currentQ.length === 0 && !liveCallRef.current) {
                  void api.hideToastWindow().catch(() => {});
                }
                return currentQ;
              });
            }, 2000);
          } else {
            setQueue((currentQ) => {
              hideIfEverythingIdle(currentQ.length);
              return currentQ;
            });
          }
          return;
        }

        if (endedTimerRef.current !== null) {
          window.clearTimeout(endedTimerRef.current);
          endedTimerRef.current = null;
        }
        endedCallRef.current = null;
        setEndedCall(null);
        if (call.ringerSilenced) {
          setCallSilenced(true);
        } else if (liveCallRef.current?.callId !== call.callId) {
          setCallSilenced(false);
        }
        setCallBusy(false);
        liveCallRef.current = call;
        setLiveCall(call);
      }),
    ];

    const handlePointerExit = () => {
      setHoverState(false);
    };
    const handleWindowMouseOut = (e: MouseEvent) => {
      if (!e.relatedTarget) {
        setHoverState(false);
      }
    };
    const handleStorage = () => {
      setThemeMode(readCachedTheme());
      setLanguage(readCachedLanguage());
    };

    document.addEventListener("mouseleave", handlePointerExit);
    window.addEventListener("mouseout", handleWindowMouseOut);
    window.addEventListener("blur", handlePointerExit);
    window.addEventListener("storage", handleStorage);

    return () => {
      document.removeEventListener("mouseleave", handlePointerExit);
      window.removeEventListener("mouseout", handleWindowMouseOut);
      window.removeEventListener("blur", handlePointerExit);
      window.removeEventListener("storage", handleStorage);
      if (endedTimerRef.current !== null) {
        window.clearTimeout(endedTimerRef.current);
      }
      unlisteners.forEach((p) => void p.then((un) => un()));
    };
  }, [filterQueueAgainstCooldown, hideIfEverythingIdle, setHoverState]);

  useEffect(() => {
    if (!liveCall) return;
    setCallNow(Date.now());
    const id = window.setInterval(() => setCallNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [liveCall]);

  useEffect(() => {
    if (!instanceId || !activeKey) return;

    mountedAtRef.current = performance.now();
    lastHeightRef.current = 0;

    isReplyingRef.current = false;
    setHoverState(false);
    setReplyOpen(false);
    setReplyText("");
    setSending(false);
    setSentDone(false);
    setReplyError(null);
    setOtpCopied(false);
    setClipboardCopied(false);

    const totalMs = activeDurationOverrideMs ?? durationMsRef.current;
    remainingMsRef.current = totalMs;
    lastTickRef.current = performance.now();
    setProgressPct(100);

    let fired = false;

    const timer = window.setInterval(() => {
      const now = performance.now();
      if (isHoveredRef.current || isReplyingRef.current) {
        lastTickRef.current = now;
        return;
      }

      const dt = Math.min(Math.max(0, now - lastTickRef.current), 200);
      lastTickRef.current = now;
      remainingMsRef.current = Math.max(0, remainingMsRef.current - dt);

      const pct = (remainingMsRef.current / totalMs) * 100;
      setProgressPct(pct);

      if (remainingMsRef.current <= 0 && !fired) {
        fired = true;
        window.clearInterval(timer);
        void closePopupOnlyRef.current(activeKey);
      }
    }, TICK_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [instanceId, activeKey, activeDurationOverrideMs, setHoverState]);

  useEffect(() => {
    if (queue.length === 0 && !liveCall && !endedCall) {
      lastHeightRef.current = 0;
      isReplyingRef.current = false;
      setHoverState(false);
      setReplyOpen(false);
      setSending(false);
      void api.hideToastWindow().catch(() => {});
    }
  }, [queue.length, liveCall, endedCall, setHoverState]);

  const syncWindowSize = useCallback((focusWindow: boolean) => {
    const el = contentRef.current;
    if (!el) return;
    const targetHeight = Math.max(112, Math.ceil(el.offsetHeight) + 4);
    if (focusWindow || Math.abs(targetHeight - lastHeightRef.current) >= 2) {
      lastHeightRef.current = targetHeight;
      void api.syncToastWindow(targetHeight, focusWindow).catch(() => {});
    }
  }, []);

  useLayoutEffect(() => {
    if (!active && !liveCall && !endedCall) return;
    syncWindowSize(replyOpen);
  }, [
    active,
    liveCall,
    endedCall,
    callSilenced,
    callBusy,
    replyOpen,
    sentDone,
    replyError,
    clipboardCopied,
    language,
    syncWindowSize,
  ]);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      syncWindowSize(false);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [instanceId, liveCall?.callId, liveCall?.state, endedCall?.call.callId, syncWindowSize]);

  const handleOpenReply = () => {
    setReplyError(null);
    setReplyOpen(true);
    window.setTimeout(() => {
      syncWindowSize(true);
      inputRef.current?.focus();
    }, 25);
  };

  const handleSendReply = async () => {
    if (!active) return;
    const trimmed = replyText.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setReplyError(null);
    localReplyKeyRef.current = active.key;
    const sentKey = active.key;
    const prevBody = (active.bigText || active.text || "").trim();

    try {
      await api.sendReply(sentKey, trimmed);
      recentRepliesRef.current.set(sentKey, {
        reply: trimmed,
        body: prevBody,
        ts: Date.now(),
      });
      inputRef.current?.blur();
      setReplyOpen(false);
      setSending(false);
      setHoverState(false);
      setSentDone(true);

      window.setTimeout(() => {
        if (localReplyKeyRef.current === sentKey) {
          localReplyKeyRef.current = null;
        }
        void closePopupOnlyRef.current(sentKey);
      }, 650);
    } catch (e) {
      localReplyKeyRef.current = null;
      setSending(false);
      setReplyError(translateBackendError(e, getDictionary(languageRef.current)));
    }
  };

  const handleDismissEverywhere = async () => {
    if (!active) return;
    const key = active.key;
    setQueue((prev) => prev.filter((item) => item.key !== key));
    await api.dismissNotification(key).catch(() => {});
  };

  const handleCopyOtp = async () => {
    if (!active?.otp) return;
    await copyText(active.otp);
    setOtpCopied(true);
    window.setTimeout(() => setOtpCopied(false), 1500);
  };

  const handleCopyClipboardToast = async () => {
    if (!active) return;
    const textToCopy = active.bigText || active.text;
    await copyText(textToCopy);
    setClipboardCopied(true);
    setHoverState(false);
    const clipKey = active.key;
    window.setTimeout(() => {
      void closePopupOnlyRef.current(clipKey);
    }, 550);
  };

  const handleOpenMainApp = () => {
    void api.focusMainWindow().catch(() => {});
  };

  const onInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void handleSendReply();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setReplyOpen(false);
      setReplyError(null);
    }
  };

  const handleCallAction = async (action: "answer" | "reject" | "end" | "silence_ringer") => {
    if (callBusy) return;
    if (action === "silence_ringer") {
      setCallSilenced(true);
      await api.calls.sendAction("silence_ringer").catch(() => {});
      return;
    }
    setCallBusy(true);
    try {
      await api.calls.sendAction(action);
    } catch {
      setCallBusy(false);
    }
  };

  if (!active && !liveCall && !endedCall) {
    return <div className="h-screen w-screen bg-[var(--bg-toast)]" />;
  }

  const isClipboardToast = active?.toastKind === "clipboard";
  const isFileToast = active?.toastKind === "file";
  const body = active ? active.bigText || active.text : "";
  const accentIsEmerald =
    Boolean(liveCall) ||
    Boolean(active?.otp) ||
    Boolean(isFileToast) ||
    Boolean(isClipboardToast && active?.autoCopied);

  const callElapsed =
    liveCall && liveCall.state === "active"
      ? formatCallDuration(
          Math.max(0, Math.floor((callNow - (liveCall.connectedAt ?? liveCall.startedAt)) / 1000)),
        )
      : null;

  const isCallSilenced = Boolean(liveCall?.ringerSilenced) || callSilenced;
  const PrevChevron = isRtl ? ChevronRight : ChevronLeft;
  const NextChevron = isRtl ? ChevronLeft : ChevronRight;

  return (
    <div
      onMouseEnter={() => {
        if (performance.now() - mountedAtRef.current >= HOVER_MOUNT_GRACE_MS) {
          setHoverState(true);
        }
      }}
      onMouseLeave={() => setHoverState(false)}
      className={cn(
        "box-border flex h-screen w-screen flex-col justify-between overflow-hidden border bg-[var(--bg-toast)] text-fg select-none",
        accentIsEmerald ? "border-[var(--ok-border)]" : "border-line-strong",
      )}
    >
      <div ref={contentRef} className="w-full">
        {/* Top Accent Strip */}
        <div
          className={cn(
            "h-[2px] w-full",
            accentIsEmerald ? "bg-[var(--ok-solid)]" : "bg-[var(--accent-primary)]",
          )}
        />

        {/* Pinned Persistent Call Card (NEVER auto-dismisses while ringing/dialing/active) */}
        {liveCall && (
          <div className="border-b border-line bg-[var(--bg-toast-call)]">
            <div className="flex items-center justify-between gap-2 border-b border-line bg-[var(--bg-toast-header)] px-4 py-2">
              <button
                type="button"
                onClick={handleOpenMainApp}
                className="group flex min-w-0 items-center gap-2 text-start"
              >
                <span className="size-2 shrink-0 animate-pulse rounded-full bg-ok" />
                {liveCall.state === "ringing" ? (
                  <PhoneIncoming className="size-3.5 shrink-0 text-ok" />
                ) : liveCall.state === "dialing" ? (
                  <PhoneOutgoing className="size-3.5 shrink-0 text-accent" />
                ) : (
                  <PhoneCall className="size-3.5 shrink-0 text-ok" />
                )}
                <span className="truncate text-[11px] font-semibold text-fg">
                  {liveCall.state === "ringing"
                    ? t.toastOverlay.incomingCall
                    : liveCall.state === "dialing"
                      ? t.toastOverlay.dialingCall
                      : t.toastOverlay.activeCall}
                </span>
              </button>

              {callElapsed && (
                <span
                  dir="ltr"
                  className="bidi-ltr rounded border border-[var(--ok-border)] bg-ok-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-ok tabular"
                >
                  {callElapsed}
                </span>
              )}
            </div>

            <div className="px-4 py-3">
              <div className="flex items-center gap-3">
                <CallerAvatar call={liveCall} />
                <div className="min-w-0 flex-1">
                  <div
                    dir="auto"
                    className="selectable truncate text-[14px] font-semibold text-fg"
                  >
                    {liveCall.contactName || liveCall.phoneNumber || t.toastOverlay.unknownCaller}
                  </div>
                  {liveCall.phoneNumber && (
                    <div
                      dir="ltr"
                      className="bidi-ltr selectable mt-0.5 truncate text-start font-mono text-[12px] text-muted tabular"
                    >
                      {liveCall.phoneNumber}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-end gap-2 border-t border-line pt-2.5">
                {liveCall.state === "ringing" ? (
                  <>
                    <button
                      type="button"
                      disabled={isCallSilenced}
                      onClick={() => void handleCallAction("silence_ringer")}
                      title={
                        isCallSilenced
                          ? t.toastOverlay.silencedTooltip
                          : t.toastOverlay.silenceTooltip
                      }
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors",
                        isCallSilenced
                          ? "border-line bg-elevated text-subtle"
                          : "border-line-strong bg-surface text-muted hover:text-fg",
                      )}
                    >
                      <BellOff className="size-3.5" />
                      {isCallSilenced ? t.toastOverlay.silenced : t.toastOverlay.silence}
                    </button>
                    <button
                      type="button"
                      disabled={callBusy}
                      onClick={() => void handleCallAction("reject")}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--danger-border)] bg-danger-soft px-3 text-[12px] font-semibold text-danger transition-colors hover:bg-[var(--danger-solid)] hover:text-white disabled:opacity-50"
                    >
                      <PhoneOff className="size-3.5" />
                      {t.toastOverlay.reject}
                    </button>
                    <button
                      type="button"
                      disabled={callBusy}
                      onClick={() => void handleCallAction("answer")}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ok-border)] bg-[var(--ok-solid)] px-3.5 text-[12px] font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-50"
                    >
                      <Phone className="size-3.5" />
                      {t.toastOverlay.answer}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={callBusy}
                    onClick={() => void handleCallAction("end")}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--danger-border)] bg-[var(--danger-solid)] px-4 text-[12px] font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-50"
                  >
                    <PhoneOff className="size-3.5" />
                    {t.toastOverlay.endCall}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Brief 2-second "Call Ended" Summary */}
        {!liveCall && endedCall && (
          <div className="border-b border-line bg-[var(--bg-toast-call)] px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line bg-elevated text-muted">
                  <PhoneOff className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-fg">
                    {t.toastOverlay.callEnded}
                  </div>
                  <div dir="auto" className="truncate text-[11.5px] text-muted">
                    {endedCall.call.contactName ||
                      endedCall.call.phoneNumber ||
                      t.toastOverlay.phoneCallFallback}
                  </div>
                </div>
              </div>
              {endedCall.durationSec !== null && (
                <span
                  dir="ltr"
                  className="bidi-ltr rounded border border-line bg-elevated px-2 py-0.5 font-mono text-[11px] text-fg tabular"
                >
                  {formatCallDuration(endedCall.durationSec)}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Notification / Clipboard / File Card */}
        {active && (
          <>
            {/* Header Bar */}
            <div className="flex items-center justify-between gap-2 border-b border-line bg-[var(--bg-toast-header)] px-4 py-2">
              <button
                type="button"
                onClick={handleOpenMainApp}
                title={t.toastOverlay.openSeam}
                className="group flex min-w-0 items-center gap-2 text-start"
              >
                <SeamLogo size={16} />
                {isClipboardToast ? (
                  <>
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold",
                        active.autoCopied
                          ? "border-[var(--ok-border)] bg-ok-soft text-ok"
                          : "border-[var(--accent-border)] bg-accent-soft text-accent",
                      )}
                    >
                      <ClipboardIcon className="size-2.5" />
                      {t.toastOverlay.clipboardBadge}
                    </span>
                    <span dir="auto" className="truncate text-[11px] font-medium text-muted">
                      <EmojiText text={active.appName} />
                    </span>
                  </>
                ) : isFileToast ? (
                  <>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--ok-border)] bg-ok-soft px-1.5 py-0.5 text-[10px] font-semibold text-ok">
                      <FileCheck2 className="size-2.5" />
                      {t.toastOverlay.fileReceivedBadge}
                    </span>
                    <span dir="auto" className="truncate text-[11px] font-medium text-muted">
                      <EmojiText text={active.appName} />
                    </span>
                  </>
                ) : (
                  <>
                    <span className="shrink-0 text-[11px] font-semibold tracking-[-0.01em] text-fg">
                      Seam
                    </span>
                    <span className="text-subtle">·</span>
                    <span dir="auto" className="truncate text-[11px] font-medium text-muted">
                      <EmojiText text={active.appName} />
                    </span>
                  </>
                )}
                <ExternalLink className="size-2.5 shrink-0 text-subtle opacity-0 transition-opacity group-hover:opacity-100" />
              </button>

              <div className="flex shrink-0 items-center gap-1.5">
                {queue.length > 1 && (
                  <div className="inline-flex items-center gap-0.5 rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-muted tabular">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => setIndex((i) => Math.max(0, i - 1))}
                      className="disabled:opacity-30 hover:text-fg"
                      aria-label={t.toastOverlay.prevAria}
                    >
                      <PrevChevron className="size-2.5" />
                    </button>
                    <span>
                      {index + 1}/{queue.length}
                    </span>
                    <button
                      type="button"
                      disabled={index >= queue.length - 1}
                      onClick={() => setIndex((i) => Math.min(queue.length - 1, i + 1))}
                      className="disabled:opacity-30 hover:text-fg"
                      aria-label={t.toastOverlay.nextAria}
                    >
                      <NextChevron className="size-2.5" />
                    </button>
                  </div>
                )}

                <span dir="ltr" className="bidi-ltr font-mono text-[10.5px] text-subtle tabular">
                  {clockTime(active.postedAt || active.receivedAt, language)}
                </span>

                <button
                  type="button"
                  onClick={() => void closePopupOnly(active.key)}
                  aria-label={t.toastOverlay.closePopup}
                  title={t.toastOverlay.closePopup}
                  className="flex size-5 items-center justify-center rounded text-muted transition-colors hover:bg-hover hover:text-fg"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Main Content */}
            <div className="px-4 py-3">
              {isFileToast ? (
                <>
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--ok-border)] bg-ok-soft text-ok">
                      <FileCheck2 className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div dir="auto" className="selectable truncate text-[13px] font-semibold text-fg">
                        {active.title}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-muted">
                        <span dir="ltr" className="bidi-ltr font-mono tabular">
                          {active.text}
                        </span>{" "}
                        · {t.toastOverlay.savedToFolder}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-line pt-2.5">
                    {active.filePath && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const p = active.filePath;
                            if (p) void api.files.openFile(p).catch(() => {});
                            void closePopupOnly(active.key);
                          }}
                          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--ok-border)] bg-ok-soft px-3 text-[12px] font-medium text-ok transition-colors hover:opacity-85"
                        >
                          {t.common.open}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const p = active.filePath;
                            if (p) void api.files.revealInFolder(p).catch(() => {});
                            void closePopupOnly(active.key);
                          }}
                          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-2.5 text-[12px] font-medium text-fg transition-colors hover:bg-hover"
                        >
                          <FolderOpen className="size-3.5" />
                          {t.common.folder}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void closePopupOnly(active.key)}
                      className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-elevated px-2.5 text-[12px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
                    >
                      {t.common.dismiss}
                    </button>
                  </div>
                </>
              ) : isClipboardToast ? (
                <>
                  {active.autoCopied || clipboardCopied ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-ok">
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-[var(--ok-border)] bg-ok-soft">
                          <Check className="size-3" />
                        </span>
                        <span className="text-[12.5px] font-semibold text-fg">
                          {t.toastOverlay.copiedToPc}
                        </span>
                      </div>
                      <p
                        dir="auto"
                        className="selectable line-clamp-2 rounded-lg border border-line bg-canvas px-2.5 py-2 text-[12px] leading-snug break-words text-muted"
                      >
                        <EmojiText text={body} />
                      </p>
                    </div>
                  ) : (
                    <>
                      <p
                        dir="auto"
                        className="selectable line-clamp-2 rounded-lg border border-line bg-canvas px-3 py-2 text-[12.5px] leading-snug break-words text-fg"
                      >
                        <EmojiText text={body} />
                      </p>
                      <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-line pt-2.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyClipboardToast()}
                          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--accent-border)] bg-accent-soft px-3 text-[12px] font-medium text-accent transition-colors hover:opacity-85"
                        >
                          <Copy className="size-3.5" />
                          {t.common.copy}
                        </button>
                        <button
                          type="button"
                          onClick={() => void closePopupOnly(active.key)}
                          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-elevated px-2.5 text-[12px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
                        >
                          {t.common.dismiss}
                        </button>
                      </div>
                    </>
                  )}
                </>
              ) : sentDone ? (
                <div className="flex items-center gap-2.5 py-2 text-ok">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-[var(--ok-border)] bg-ok-soft">
                    <Check className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-fg">
                      {t.toastOverlay.replySent}
                    </div>
                    <div dir="auto" className="truncate text-[11.5px] text-muted">
                      <EmojiText text={replyText} />
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start gap-3">
                    <AppIcon
                      appName={active.appName}
                      iconBase64={active.iconBase64}
                      className="mt-0.5 size-8 rounded-lg"
                    />
                    <div className="min-w-0 flex-1">
                      {active.title && (
                        <div dir="auto" className="selectable truncate text-[13px] font-semibold text-fg">
                          <EmojiText text={active.title} />
                        </div>
                      )}
                      {body && (
                        <p
                          dir="auto"
                          className="selectable mt-0.5 line-clamp-3 text-[12.5px] leading-snug break-words whitespace-pre-line text-muted"
                        >
                          <EmojiText text={body} />
                        </p>
                      )}

                      {/* Highlighted OTP Chip */}
                      {active.otp && (
                        <div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-[var(--ok-border)] bg-ok-soft px-2.5 py-1">
                          <KeyRound className="size-3.5 text-ok" />
                          <span
                            dir="ltr"
                            className="bidi-ltr selectable font-mono text-[14px] font-semibold tracking-[0.2em] text-fg tabular"
                          >
                            {active.otp}
                          </span>
                          <span className="text-[10.5px] text-ok">
                            {t.toastOverlay.autoCopied}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Inline Direct Reply Input */}
                  {replyOpen && (
                    <div className="mt-3">
                      <div className="flex items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-canvas py-1 ps-2.5 pe-1">
                        <input
                          ref={inputRef}
                          dir="auto"
                          value={replyText}
                          disabled={sending}
                          onChange={(e) => setReplyText(e.target.value)}
                          onKeyDown={onInputKeyDown}
                          placeholder={interpolate(t.toastOverlay.replyPlaceholder, {
                            target: active.title || active.appName,
                          })}
                          className="h-7 min-w-0 flex-1 bg-transparent text-[12.5px] text-fg outline-none placeholder:text-subtle"
                        />
                        <button
                          type="button"
                          disabled={!replyText.trim() || sending}
                          onClick={() => void handleSendReply()}
                          className="inline-flex h-7 items-center gap-1 rounded-md bg-fg px-2.5 text-[12px] font-medium text-canvas transition-colors hover:opacity-90 disabled:opacity-35"
                        >
                          {sending ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <CornerDownLeft className="size-3.5" />
                          )}
                          {t.common.send}
                        </button>
                      </div>
                      {replyError && <p className="mt-1.5 text-[11px] text-danger">{replyError}</p>}
                    </div>
                  )}

                  {/* Action Row */}
                  <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-line pt-2.5">
                    {active.otp && (
                      <button
                        type="button"
                        onClick={() => void handleCopyOtp()}
                        className={cn(
                          "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors",
                          otpCopied
                            ? "border-[var(--ok-border)] bg-ok-soft text-ok"
                            : "border-[var(--accent-border)] bg-accent-soft text-accent hover:opacity-85",
                        )}
                      >
                        {otpCopied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                        {otpCopied ? t.common.copied : t.toastOverlay.copyOtp}
                      </button>
                    )}

                    {active.canReply && (
                      <button
                        type="button"
                        onClick={() => (replyOpen ? setReplyOpen(false) : handleOpenReply())}
                        className={cn(
                          "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors",
                          replyOpen
                            ? "border-[var(--accent-border)] bg-accent-soft text-accent"
                            : "border-line-strong bg-elevated text-fg hover:bg-hover",
                        )}
                      >
                        <Reply className="size-3.5" />
                        {replyOpen ? t.common.cancel : t.toastOverlay.reply}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDismissEverywhere()}
                      title={t.toastOverlay.dismissTooltip}
                      className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-elevated px-2.5 text-[12px] font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
                    >
                      <Trash2 className="size-3" />
                      {t.common.dismiss}
                    </button>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>

      {/* Smooth 2px Bottom Countdown Progress Bar (notifications/clipboard/file only) */}
      {active && (
        <div className="h-[2px] w-full shrink-0 bg-[var(--bg-progress-track)]">
          <div
            className={cn(
              "h-full transition-none",
              accentIsEmerald ? "bg-[var(--ok-solid)]" : "bg-[var(--accent-primary)]",
              isPaused && "opacity-45",
            )}
            style={{ width: `${Math.max(0, Math.min(100, progressPct))}%` }}
          />
        </div>
      )}
    </div>
  );
}
