import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  MessageSquare,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  SquarePen,
  User,
} from "lucide-react";
import { EmojiText } from "@/components/common/EmojiText";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip } from "@/components/ui/tooltip";
import { useNow } from "@/hooks/useNow";
import { useI18n } from "@/i18n/useI18n";
import { api, copyText } from "@/lib/ipc";
import { extractOtp, normalizeDigits } from "@/lib/otp";
import type { AppLanguage } from "@/lib/theme";
import type { SmsMessage } from "@/lib/types";
import { clockTime, cn, hueFor, timeAgo } from "@/lib/utils";
import { useApp } from "@/store/app";

const GSM_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\u001BÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXT = "^{}\\[~]|€";

function calcSmsSegments(text: string): {
  len: number;
  limit: number;
  segments: number;
  unicode: boolean;
} {
  if (!text) return { len: 0, limit: 160, segments: 1, unicode: false };
  let gsmUnits = 0;
  let unicode = false;
  for (const ch of text) {
    if (GSM_BASIC.includes(ch)) {
      gsmUnits += 1;
    } else if (GSM_EXT.includes(ch)) {
      gsmUnits += 2;
    } else {
      unicode = true;
      break;
    }
  }
  if (!unicode) {
    if (gsmUnits <= 160) return { len: gsmUnits, limit: 160, segments: 1, unicode: false };
    return {
      len: gsmUnits,
      limit: 153,
      segments: Math.ceil(gsmUnits / 153),
      unicode: false,
    };
  }
  const uLen = text.length;
  if (uLen <= 70) return { len: uLen, limit: 70, segments: 1, unicode: true };
  return {
    len: uLen,
    limit: 67,
    segments: Math.ceil(uLen / 67),
    unicode: true,
  };
}

function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatDateDivider(
  ts: number,
  lang: AppLanguage,
  todayLabel: string,
  yesterdayLabel: string,
): string {
  const target = new Date(ts);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate(),
  ).getTime();
  const diffDays = Math.round((todayStart - targetStart) / 86_400_000);
  if (diffDays === 0) return todayLabel;
  if (diffDays === 1) return yesterdayLabel;
  return target.toLocaleDateString(lang === "fa" ? "fa-IR" : undefined, {
    month: "short",
    day: "numeric",
    year: target.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

function AvatarBadge({ label, size = "md" }: { label: string; size?: "sm" | "md" }) {
  const initials = label
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  const hue = hueFor(label || "SMS");
  return (
    <div
      style={{
        backgroundColor: `hsl(${hue} 62% 48% / var(--monogram-bg-a))`,
        borderColor: `hsl(${hue} 68% 55% / var(--monogram-border-a))`,
        color: `hsl(${hue} 78% var(--monogram-fg-l))`,
      }}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full border font-semibold",
        size === "sm" ? "size-8 text-[11px]" : "size-9 text-[12px]",
      )}
    >
      {initials || "?"}
    </div>
  );
}

export function MessagesView() {
  const { lang, t, fmt, err } = useI18n();
  const connection = useApp((s) => s.connection);
  const contacts = useApp((s) => s.contacts);
  const smsSims = useApp((s) => s.smsSims);
  const preferredCallSimId = useApp((s) => s.preferredCallSimId);
  const setPreferredCallSimId = useApp((s) => s.setPreferredCallSimId);
  const smsThreads = useApp((s) => s.smsThreads);
  const smsMessagesByThread = useApp((s) => s.smsMessagesByThread);
  const smsThreadsLoading = useApp((s) => s.smsThreadsLoading);
  const smsMessagesLoading = useApp((s) => s.smsMessagesLoading);
  const smsPermissionMissing = useApp((s) => s.smsPermissionMissing);
  const activeSmsThreadId = useApp((s) => s.activeSmsThreadId);
  const newSmsRecipient = useApp((s) => s.newSmsRecipient);

  const setSmsThreadsLoading = useApp((s) => s.setSmsThreadsLoading);
  const setSmsMessagesLoading = useApp((s) => s.setSmsMessagesLoading);
  const selectSmsThread = useApp((s) => s.selectSmsThread);
  const startNewSms = useApp((s) => s.startNewSms);
  const addOptimisticSms = useApp((s) => s.addOptimisticSms);
  const openSmsForRecipient = useApp((s) => s.openSmsForRecipient);
  const toast = useApp((s) => s.toast);

  const [threadSearch, setThreadSearch] = useState("");
  const [composerText, setComposerText] = useState("");
  const [toInput, setToInput] = useState(newSmsRecipient?.address ?? "");
  const [selectedSubId, setSelectedSubId] = useState<number | null>(null);
  const [copiedOtpMsgId, setCopiedOtpMsgId] = useState<string | null>(null);
  const [toFocused, setToFocused] = useState(false);

  const now = useNow(30_000);
  const timelineEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isNewMode = newSmsRecipient !== null;

  useEffect(() => {
    if (newSmsRecipient) {
      setToInput(newSmsRecipient.address);
    }
  }, [newSmsRecipient]);

  useEffect(() => {
    if (smsSims.length > 0 && selectedSubId === null) {
      setSelectedSubId(smsSims[0]?.subscriptionId ?? null);
    }
  }, [selectedSubId, smsSims]);

  const refreshThreads = useCallback(async () => {
    if (!connection.connected) return;
    setSmsThreadsLoading(true);
    try {
      await api.sms.requestThreads(50);
      if (useApp.getState().contacts.length === 0) {
        void api.calls.requestContacts().catch(() => {});
      }
    } catch (e) {
      setSmsThreadsLoading(false);
      toast("error", err(e));
    }
  }, [connection.connected, err, setSmsThreadsLoading, toast]);

  const loadThreadMessages = useCallback(
    async (threadId: string, address?: string) => {
      if (!connection.connected || !threadId || threadId.startsWith("pending::")) return;
      setSmsMessagesLoading(true);
      try {
        await api.sms.requestMessages(threadId, address, 100);
      } catch (e) {
        setSmsMessagesLoading(false);
        toast("error", err(e));
      }
    },
    [connection.connected, err, setSmsMessagesLoading, toast],
  );

  useEffect(() => {
    if (connection.connected) {
      void refreshThreads();
    }
  }, [connection.connected, refreshThreads]);

  const activeThread = useMemo(
    () => smsThreads.find((th) => th.threadId === activeSmsThreadId) ?? null,
    [activeSmsThreadId, smsThreads],
  );

  useEffect(() => {
    if (!isNewMode && activeThread && connection.connected) {
      if (!useApp.getState().smsMessagesByThread[activeThread.threadId]) {
        void loadThreadMessages(activeThread.threadId, activeThread.address);
      }
    }
  }, [activeThread, connection.connected, isNewMode, loadThreadMessages]);

  const activeMessages: SmsMessage[] = useMemo(() => {
    if (isNewMode || !activeSmsThreadId) return [];
    return smsMessagesByThread[activeSmsThreadId] ?? [];
  }, [activeSmsThreadId, isNewMode, smsMessagesByThread]);

  useEffect(() => {
    timelineEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSmsThreadId, activeMessages.length]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [composerText]);

  const filteredThreads = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    const qDigits = normalizeDigits(q).replace(/[^\d+]/g, "");
    if (!q) return smsThreads;
    return smsThreads.filter((th) => {
      if (th.contactName?.toLowerCase().includes(q)) return true;
      if (th.snippet.toLowerCase().includes(q)) return true;
      if (th.address.toLowerCase().includes(q)) return true;
      return qDigits.length > 0 && normalizeDigits(th.address).includes(qDigits);
    });
  }, [smsThreads, threadSearch]);

  const recipientSuggestions = useMemo(() => {
    if (!isNewMode) return [];
    const q = toInput.trim().toLowerCase();
    const qDigits = normalizeDigits(q).replace(/[^\d+]/g, "");
    if (!q) return contacts.slice(0, 5);
    return contacts
      .filter((c) => {
        if (c.displayName.toLowerCase().includes(q)) return true;
        return c.phones.some((p) => {
          if (p.number.toLowerCase().includes(q)) return true;
          return qDigits.length > 0 && normalizeDigits(p.number).includes(qDigits);
        });
      })
      .slice(0, 5);
  }, [contacts, isNewMode, toInput]);

  const activeCallSim = useMemo(() => {
    if (smsSims.length < 2) return null;
    return smsSims.find((sim) => sim.subscriptionId === preferredCallSimId) ?? smsSims[0] ?? null;
  }, [preferredCallSimId, smsSims]);
  const callSimId = activeCallSim?.subscriptionId ?? null;

  const segInfo = useMemo(() => calcSmsSegments(composerText), [composerText]);

  const currentAddress = isNewMode ? toInput.trim() : (activeThread?.address ?? "");
  const currentContactName = isNewMode
    ? (newSmsRecipient?.contactName ?? null)
    : (activeThread?.contactName ?? null);

  const sendMessage = async (bodyOverride?: string) => {
    const body = (bodyOverride ?? composerText).trimEnd();
    const targetAddr = currentAddress.trim();
    if (!body.trim() || !targetAddr) return;
    if (!connection.connected) {
      toast("error", t.messages.connectFirst);
      return;
    }

    const threadKey = activeThread?.threadId ?? `pending::${targetAddr}`;
    if (!bodyOverride) setComposerText("");

    try {
      const reqId = await api.sms.send(targetAddr, body, selectedSubId);
      addOptimisticSms(reqId, threadKey, targetAddr, currentContactName, body);
    } catch (e) {
      toast("error", err(e));
    }
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const handleCopyOtp = async (msgId: string, code: string) => {
    await copyText(code);
    setCopiedOtpMsgId(msgId);
    window.setTimeout(() => setCopiedOtpMsgId((cur) => (cur === msgId ? null : cur)), 1600);
  };

  const totalUnread = useMemo(
    () => smsThreads.reduce((sum, th) => sum + th.unreadCount, 0),
    [smsThreads],
  );

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={t.messages.title}
        description={t.messages.description}
        actions={
          <div className="flex items-center gap-2">
            {totalUnread > 0 && (
              <Badge variant="accent">{fmt(t.messages.unreadBadge, { count: totalUnread })}</Badge>
            )}
            <Button variant="secondary" size="sm" onClick={startNewSms}>
              <SquarePen />
              {t.messages.newMessage}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!connection.connected || smsThreadsLoading}
              onClick={() => void refreshThreads()}
            >
              <RefreshCw className={cn(smsThreadsLoading && "animate-spin")} />
              {t.common.refresh}
            </Button>
          </div>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-8 py-6">
        {smsPermissionMissing && (
          <div className="mb-4 flex items-center gap-3 rounded-xl border border-[var(--warn-border)] bg-warn-soft px-4 py-3 text-[12.5px] text-fg">
            <AlertTriangle className="size-4 shrink-0 text-warn" />
            <span>{t.messages.permissionMissing}</span>
          </div>
        )}

        <div className="card-surface grid min-h-0 flex-1 overflow-hidden rounded-2xl md:grid-cols-[320px_1fr]">
          {/* Conversations List */}
          <aside className="flex min-h-0 flex-col border-b border-line bg-sidebar md:border-e md:border-b-0">
            <div className="flex items-center gap-2 border-b border-line p-3">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 start-2.5 size-3.5 -translate-y-1/2 text-subtle" />
                <Input
                  dir="auto"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder={t.messages.searchPlaceholder}
                  className="h-8 ps-8 text-[12.5px]"
                />
              </div>
            </div>

            <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
              {!connection.connected && smsThreads.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title={t.messages.disconnectedTitle}
                  description={t.messages.disconnectedDesc}
                />
              ) : filteredThreads.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title={smsThreadsLoading ? t.messages.loadingThreads : t.messages.noConversations}
                  description={
                    smsThreads.length === 0
                      ? t.messages.emptyInboxDesc
                      : t.messages.emptySearchDesc
                  }
                />
              ) : (
                filteredThreads.map((thread) => {
                  const selected = !isNewMode && activeSmsThreadId === thread.threadId;
                  const display = thread.contactName || thread.address || t.common.unknown;
                  return (
                    <button
                      key={thread.threadId}
                      type="button"
                      onClick={() => selectSmsThread(thread.threadId)}
                      className={cn(
                        "flex w-full items-start gap-3 px-3.5 py-3 text-start transition-colors",
                        selected ? "bg-accent-soft" : "hover:bg-hover",
                      )}
                    >
                      <AvatarBadge label={display} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            dir="auto"
                            className={cn(
                              "truncate text-[13px]",
                              thread.unreadCount > 0 ? "font-semibold text-fg" : "font-medium text-fg",
                            )}
                          >
                            {display}
                          </span>
                          <span className="shrink-0 font-mono text-[10.5px] text-subtle tabular">
                            {timeAgo(thread.timestamp, now, lang)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p
                            dir="auto"
                            className={cn(
                              "line-clamp-1 text-[12px]",
                              thread.unreadCount > 0 ? "font-medium text-fg" : "text-muted",
                            )}
                          >
                            <EmojiText text={thread.snippet || t.messages.noMessagesSnippet} />
                          </p>
                          {thread.unreadCount > 0 && (
                            <span className="inline-flex min-w-[18px] shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)] px-1.5 font-mono text-[10px] leading-[17px] font-semibold text-white tabular">
                              {thread.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Conversation Thread & Composer */}
          <section className="flex min-h-0 flex-col bg-canvas/50">
            {!isNewMode && !activeThread ? (
              <EmptyState
                icon={MessageSquare}
                title={t.messages.selectTitle}
                description={t.messages.selectDesc}
                action={
                  <Button variant="primary" size="sm" onClick={startNewSms}>
                    <SquarePen />
                    {t.messages.newMessage}
                  </Button>
                }
              />
            ) : (
              <>
                {/* Thread Header / New Recipient Header */}
                <div className="shrink-0 border-b border-line bg-surface px-5 py-3">
                  {isNewMode ? (
                    <div className="relative flex items-center gap-3">
                      <span className="text-[12.5px] font-medium text-muted">
                        {t.messages.toLabel}
                      </span>
                      <div className="relative flex-1">
                        <Input
                          dir="auto"
                          autoFocus
                          value={toInput}
                          onFocus={() => setToFocused(true)}
                          onBlur={() => window.setTimeout(() => setToFocused(false), 150)}
                          onChange={(e) => setToInput(e.target.value)}
                          placeholder={t.messages.recipientPlaceholder}
                          className="font-mono text-[13px]"
                        />

                        {toFocused && recipientSuggestions.length > 0 && (
                          <div className="absolute inset-x-0 z-30 mt-1.5 divide-y divide-line overflow-hidden rounded-xl border border-line-strong bg-raised shadow-[var(--shadow-pop)]">
                            {recipientSuggestions.map((c) => {
                              const primary = c.phones[0]?.number ?? "";
                              if (!primary) return null;
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    openSmsForRecipient(primary, c.displayName);
                                    setToFocused(false);
                                  }}
                                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-start transition-colors hover:bg-hover"
                                >
                                  <span className="flex min-w-0 items-center gap-2">
                                    <User className="size-3.5 shrink-0 text-accent" />
                                    <span
                                      dir="auto"
                                      className="truncate text-[12.5px] font-medium text-fg"
                                    >
                                      {c.displayName}
                                    </span>
                                  </span>
                                  <span
                                    dir="ltr"
                                    className="bidi-ltr shrink-0 font-mono text-[11.5px] text-muted tabular"
                                  >
                                    {primary}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <AvatarBadge
                          label={activeThread?.contactName || activeThread?.address || "?"}
                        />
                        <div className="min-w-0">
                          <div dir="auto" className="truncate text-[14px] font-semibold text-fg">
                            {activeThread?.contactName || activeThread?.address || t.common.unknown}
                          </div>
                          <div
                            dir="ltr"
                            className="bidi-ltr selectable truncate text-start font-mono text-[11.5px] text-muted tabular"
                          >
                            {activeThread?.address}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {activeThread?.address && smsSims.length >= 2 && (
                          <div className="inline-flex items-center gap-0.5 rounded-lg border border-line bg-canvas p-0.5">
                            {smsSims.slice(0, 2).map((sim) => {
                              const selected = activeCallSim?.subscriptionId === sim.subscriptionId;
                              return (
                                <Tooltip
                                  key={sim.subscriptionId}
                                  content={fmt(t.messages.callViaSimTooltip, {
                                    sim: sim.displayName,
                                  })}
                                >
                                  <button
                                    type="button"
                                    onClick={() => setPreferredCallSimId(sim.subscriptionId)}
                                    className={cn(
                                      "rounded-md px-2 py-0.5 font-mono text-[10.5px] font-medium transition-colors",
                                      selected
                                        ? "border border-[var(--ok-border)] bg-ok-soft text-ok"
                                        : "text-muted hover:text-fg",
                                    )}
                                  >
                                    {fmt(t.common.simSlot, { slot: sim.slotIndex + 1 })}
                                  </button>
                                </Tooltip>
                              );
                            })}
                          </div>
                        )}
                        {activeThread?.address && (
                          <Tooltip
                            content={
                              activeCallSim
                                ? fmt(t.messages.callViaSimBtn, {
                                    slot: activeCallSim.slotIndex + 1,
                                  })
                                : t.messages.callOnPhoneTooltip
                            }
                          >
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={!connection.connected}
                              onClick={() =>
                                void api.calls
                                  .sendAction("dial", activeThread.address, callSimId)
                                  .then(() =>
                                    toast(
                                      "info",
                                      activeCallSim
                                        ? fmt(t.messages.callingViaSim, {
                                            number: activeThread.address,
                                            slot: activeCallSim.slotIndex + 1,
                                          })
                                        : fmt(t.messages.callingPhone, {
                                            number: activeThread.address,
                                          }),
                                    ),
                                  )
                                  .catch((e) => toast("error", err(e)))
                              }
                            >
                              <Phone className="size-3.5 text-ok" />
                              {t.messages.callBtn}
                            </Button>
                          </Tooltip>
                        )}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={!connection.connected || smsMessagesLoading}
                          aria-label={t.messages.refreshThreadAria}
                          onClick={() =>
                            activeThread &&
                            void loadThreadMessages(activeThread.threadId, activeThread.address)
                          }
                        >
                          <RefreshCw className={cn(smsMessagesLoading && "animate-spin")} />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Message Timeline */}
                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                  {isNewMode ? (
                    <div className="flex h-full flex-col items-center justify-center text-center">
                      <div className="card-surface rounded-xl px-5 py-4">
                        <div className="text-[13px] font-medium text-fg">
                          {t.messages.newSmsTitle}
                        </div>
                        <p className="mt-1 text-[12px] text-muted">{t.messages.newSmsDesc}</p>
                      </div>
                    </div>
                  ) : smsMessagesLoading && activeMessages.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-[12.5px] text-muted">
                      {t.messages.loadingMessages}
                    </div>
                  ) : activeMessages.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-[12.5px] text-muted">
                      {t.messages.emptyThread}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {activeMessages.map((msg, idx) => {
                        const prev = activeMessages[idx - 1];
                        const showDateDivider =
                          !prev || dayKey(prev.timestamp) !== dayKey(msg.timestamp);
                        const isOutgoing = msg.direction === "outgoing";
                        const otpCode = !isOutgoing ? extractOtp(msg.body) : null;

                        return (
                          <div key={msg.id} className="space-y-2">
                            {showDateDivider && (
                              <div className="flex justify-center py-2">
                                <span className="rounded-full border border-line bg-surface px-3 py-0.5 text-[11px] font-medium text-subtle">
                                  {formatDateDivider(
                                    msg.timestamp,
                                    lang,
                                    t.messages.today,
                                    t.messages.yesterday,
                                  )}
                                </span>
                              </div>
                            )}

                            <div
                              className={cn(
                                "flex flex-col",
                                isOutgoing ? "items-end" : "items-start",
                              )}
                            >
                              <div
                                className={cn(
                                  "max-w-[78%] rounded-2xl border px-3.5 py-2.5 text-[13px] leading-relaxed",
                                  isOutgoing
                                    ? msg.status === "failed"
                                      ? "rounded-ee-sm border-[var(--danger-border)] bg-danger-soft text-fg"
                                      : "rounded-ee-sm border-[var(--border-bubble-out)] bg-[var(--bg-bubble-out)] text-fg"
                                    : "rounded-es-sm border-line bg-surface text-fg shadow-xs",
                                )}
                              >
                                <p
                                  dir="auto"
                                  className="selectable break-words whitespace-pre-wrap"
                                >
                                  <EmojiText text={msg.body} />
                                </p>

                                <div
                                  className={cn(
                                    "mt-1.5 flex items-center gap-2 font-mono text-[10px] tabular",
                                    isOutgoing
                                      ? "justify-end text-[var(--text-bubble-out-meta)]"
                                      : "text-subtle",
                                  )}
                                >
                                  <span dir="ltr" className="bidi-ltr">
                                    {clockTime(msg.timestamp, lang)}
                                  </span>
                                  {isOutgoing && (
                                    <span
                                      className={cn(
                                        msg.status === "failed" && "text-danger",
                                        msg.status === "sending" && "text-muted",
                                      )}
                                    >
                                      ·{" "}
                                      {msg.status === "sending"
                                        ? t.messages.sendingStatus
                                        : msg.status === "failed"
                                          ? t.messages.failedStatus
                                          : t.messages.sentStatus}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Inline Failed Retry */}
                              {isOutgoing && msg.status === "failed" && (
                                <button
                                  type="button"
                                  onClick={() => void sendMessage(msg.body)}
                                  className="mt-1 inline-flex items-center gap-1 rounded-md border border-[var(--danger-border)] bg-danger-soft px-2 py-0.5 text-[11px] font-medium text-danger hover:opacity-85"
                                >
                                  <RotateCcw className="size-3" />
                                  {t.common.retry}
                                </button>
                              )}

                              {/* 1-Click OTP Copy Pill */}
                              {otpCode && (
                                <button
                                  type="button"
                                  onClick={() => void handleCopyOtp(msg.id, otpCode)}
                                  className={cn(
                                    "mt-1.5 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                                    copiedOtpMsgId === msg.id
                                      ? "border-[var(--ok-border)] bg-ok-soft text-ok"
                                      : "border-[var(--ok-border)] bg-ok-soft text-ok hover:opacity-85",
                                  )}
                                >
                                  {copiedOtpMsgId === msg.id ? (
                                    <Check className="size-3.5" />
                                  ) : (
                                    <KeyRound className="size-3.5" />
                                  )}
                                  <span dir="ltr" className="bidi-ltr font-mono">
                                    {copiedOtpMsgId === msg.id
                                      ? fmt(t.messages.copiedOtp, { code: otpCode })
                                      : fmt(t.messages.copyOtp, { code: otpCode })}
                                  </span>
                                  {copiedOtpMsgId !== msg.id && (
                                    <Copy className="size-3 opacity-70" />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      <div ref={timelineEndRef} />
                    </div>
                  )}
                </div>

                {/* Composer Footer */}
                <div className="shrink-0 border-t border-line bg-surface px-4 py-3">
                  <div className="flex items-end gap-2 rounded-xl border border-line bg-canvas px-3 py-2 focus-within:border-[var(--accent-primary)]/50">
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      dir="auto"
                      value={composerText}
                      onChange={(e) => setComposerText(e.target.value)}
                      onKeyDown={handleComposerKeyDown}
                      placeholder={
                        currentAddress
                          ? fmt(t.messages.composerPlaceholder, {
                              target: currentContactName || currentAddress,
                            })
                          : t.messages.composerNoRecipient
                      }
                      className="max-h-[132px] min-h-[24px] flex-1 resize-none bg-transparent py-1 text-[13px] leading-snug text-fg placeholder:text-subtle outline-none"
                    />
                    <Button
                      size="sm"
                      disabled={
                        !connection.connected || !currentAddress || !composerText.trim()
                      }
                      onClick={() => void sendMessage()}
                      className="h-8 shrink-0 bg-[var(--accent-primary)] px-3 text-white hover:opacity-90 disabled:bg-elevated disabled:text-subtle"
                    >
                      <Send className="size-3.5" />
                      {t.common.send}
                    </Button>
                  </div>

                  {/* Segment Counter & Dual-SIM Picker */}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1">
                    <span className="font-mono text-[11px] text-subtle tabular">
                      {fmt(t.messages.smsCount, {
                        len: segInfo.len,
                        limit: segInfo.limit,
                        segments: segInfo.segments,
                      })}
                      {segInfo.unicode ? ` ${t.messages.unicodeTag}` : ""}
                    </span>

                    {smsSims.length >= 2 ? (
                      <div className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas p-0.5">
                        {smsSims.map((sim) => {
                          const active = selectedSubId === sim.subscriptionId;
                          return (
                            <Tooltip key={sim.subscriptionId} content={sim.displayName}>
                              <button
                                type="button"
                                onClick={() => setSelectedSubId(sim.subscriptionId)}
                                className={cn(
                                  "rounded-md px-2 py-0.5 font-mono text-[10.5px] font-medium transition-colors",
                                  active
                                    ? "border border-[var(--accent-border)] bg-accent-soft text-accent"
                                    : "text-muted hover:text-fg",
                                )}
                              >
                                {fmt(t.common.simSlot, { slot: sim.slotIndex + 1 })} ·{" "}
                                {sim.displayName}
                              </button>
                            </Tooltip>
                          );
                        })}
                      </div>
                    ) : (
                      <span className="text-[11px] text-subtle">{t.messages.enterHint}</span>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
