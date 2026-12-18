import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Delete,
  MessageSquare,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  RefreshCw,
  Search,
  User,
} from "lucide-react";
import { CopyButton } from "@/components/common/CopyButton";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip } from "@/components/ui/tooltip";
import { useNow } from "@/hooks/useNow";
import { useI18n } from "@/i18n/useI18n";
import { api } from "@/lib/ipc";
import type { CallLogEntry, CallType } from "@/lib/types";
import { clockTime, cn, formatCallDuration, timeAgo } from "@/lib/utils";
import { useApp } from "@/store/app";

type CallFilter = "all" | "missed" | "incoming" | "outgoing";

const KEYPAD: Array<{ main: string; sub?: string }> = [
  { main: "1" },
  { main: "2", sub: "ABC" },
  { main: "3", sub: "DEF" },
  { main: "4", sub: "GHI" },
  { main: "5", sub: "JKL" },
  { main: "6", sub: "MNO" },
  { main: "7", sub: "PQRS" },
  { main: "8", sub: "TUV" },
  { main: "9", sub: "WXYZ" },
  { main: "*" },
  { main: "0", sub: "+" },
  { main: "#" },
];

function CallDirectionIcon({ type }: { type: CallType }) {
  switch (type) {
    case "incoming":
      return (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--ok-border)] bg-ok-soft text-ok">
          <PhoneIncoming className="size-3.5" />
        </span>
      );
    case "outgoing":
      return (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-accent-soft text-accent">
          <PhoneOutgoing className="size-3.5" />
        </span>
      );
    case "missed":
    case "rejected":
      return (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--danger-border)] bg-danger-soft text-danger">
          <PhoneMissed className="size-3.5" />
        </span>
      );
  }
}

function normalizeSearchDigits(value: string): string {
  return value.replace(/[^\d+*#]/g, "");
}

export function CallsView() {
  const { lang, t, fmt, err } = useI18n();
  const connection = useApp((s) => s.connection);
  const activeCall = useApp((s) => s.activeCall);
  const callLog = useApp((s) => s.callLog);
  const callLogLoading = useApp((s) => s.callLogLoading);
  const setCallLogLoading = useApp((s) => s.setCallLogLoading);
  const callLogPermissionMissing = useApp((s) => s.callLogPermissionMissing);
  const contacts = useApp((s) => s.contacts);
  const sims = useApp((s) => s.smsSims);
  const preferredCallSimId = useApp((s) => s.preferredCallSimId);
  const setPreferredCallSimId = useApp((s) => s.setPreferredCallSimId);
  const dialDraft = useApp((s) => s.dialDraft);
  const setDialDraft = useApp((s) => s.setDialDraft);
  const openSmsForRecipient = useApp((s) => s.openSmsForRecipient);
  const toast = useApp((s) => s.toast);

  const [filter, setFilter] = useState<CallFilter>("all");
  const [search, setSearch] = useState("");
  const [dialingBusy, setDialingBusy] = useState(false);

  const now = useNow(30_000);
  const [callTick, setCallTick] = useState(() => Date.now());

  const filters: Array<{ id: CallFilter; label: string }> = [
    { id: "all", label: t.calls.filters.all },
    { id: "missed", label: t.calls.filters.missed },
    { id: "incoming", label: t.calls.filters.incoming },
    { id: "outgoing", label: t.calls.filters.outgoing },
  ];

  useEffect(() => {
    if (!activeCall) return;
    setCallTick(Date.now());
    const id = window.setInterval(() => setCallTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeCall]);

  const refreshHistory = useCallback(async () => {
    if (!connection.connected) return;
    setCallLogLoading(true);
    try {
      await api.calls.requestCallLog(100);
      if (useApp.getState().contacts.length === 0) {
        void api.calls.requestContacts().catch(() => {});
      }
    } catch (e) {
      setCallLogLoading(false);
      toast("error", err(e));
    }
  }, [connection.connected, err, setCallLogLoading, toast]);

  useEffect(() => {
    if (connection.connected) {
      void refreshHistory();
    }
  }, [connection.connected, refreshHistory]);

  const filteredCalls = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = normalizeSearchDigits(q);
    return callLog.filter((item) => {
      if (filter === "missed" && item.callType !== "missed" && item.callType !== "rejected") {
        return false;
      }
      if (filter === "incoming" && item.callType !== "incoming") return false;
      if (filter === "outgoing" && item.callType !== "outgoing") return false;
      if (!q) return true;
      const nameHit = item.contactName?.toLowerCase().includes(q) ?? false;
      const numHit = item.phoneNumber.toLowerCase().includes(q);
      const digitHit =
        qDigits.length > 0 && normalizeSearchDigits(item.phoneNumber).includes(qDigits);
      return nameHit || numHit || digitHit;
    });
  }, [callLog, filter, search]);

  const dialMatches = useMemo(() => {
    const raw = dialDraft.trim();
    if (!raw || contacts.length === 0) return [];
    const digits = normalizeSearchDigits(raw);
    const lower = raw.toLowerCase();
    return contacts
      .filter((c) => {
        if (c.displayName.toLowerCase().includes(lower)) return true;
        return c.phones.some((p) => {
          const pNorm = normalizeSearchDigits(p.number);
          return (
            p.number.toLowerCase().includes(lower) ||
            (digits.length > 0 && pNorm.includes(digits))
          );
        });
      })
      .slice(0, 3);
  }, [contacts, dialDraft]);

  const activeCallSim = useMemo(() => {
    if (sims.length < 2) return null;
    return sims.find((sim) => sim.subscriptionId === preferredCallSimId) ?? sims[0] ?? null;
  }, [preferredCallSimId, sims]);
  const callSimId = activeCallSim?.subscriptionId ?? null;

  const placeCall = async (number: string) => {
    const cleaned = number.trim();
    if (!cleaned) return;
    if (!connection.connected) {
      toast("error", t.calls.connectFirst);
      return;
    }
    setDialingBusy(true);
    try {
      await api.calls.sendAction("dial", cleaned, callSimId);
      toast(
        "info",
        activeCallSim
          ? fmt(t.calls.callingViaSim, { number: cleaned, slot: activeCallSim.slotIndex + 1 })
          : fmt(t.calls.callingPhone, { number: cleaned }),
      );
    } catch (e) {
      toast("error", err(e));
    } finally {
      setDialingBusy(false);
    }
  };

  const appendDialChar = (ch: string) => {
    setDialDraft(`${dialDraft}${ch}`.slice(0, 32));
  };

  const backspaceDial = () => {
    setDialDraft(dialDraft.slice(0, -1));
  };

  const missedCount = useMemo(
    () => callLog.filter((c) => c.callType === "missed" || c.callType === "rejected").length,
    [callLog],
  );

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={t.calls.title}
        description={t.calls.description}
        actions={
          <div className="flex items-center gap-2">
            {missedCount > 0 && (
              <Badge variant="danger">{fmt(t.calls.missedCount, { count: missedCount })}</Badge>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={!connection.connected || callLogLoading}
              onClick={() => void refreshHistory()}
            >
              <RefreshCw className={cn(callLogLoading && "animate-spin")} />
              {t.common.refresh}
            </Button>
          </div>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-8 py-6">
        {callLogPermissionMissing && (
          <div className="mb-4 flex items-center gap-3 rounded-xl border border-[var(--warn-border)] bg-warn-soft px-4 py-3 text-[12.5px] text-fg">
            <AlertTriangle className="size-4 shrink-0 text-warn" />
            <span>{t.calls.permissionMissing}</span>
          </div>
        )}

        {activeCall && activeCall.state !== "idle" && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--ok-border)] bg-ok-soft px-5 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[var(--ok-border)] bg-surface text-ok">
                <PhoneCall className="size-4" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span dir="auto" className="truncate text-[14px] font-semibold text-fg">
                    {activeCall.contactName || activeCall.phoneNumber || t.titlebar.unknownCaller}
                  </span>
                  <Badge variant="ok">
                    {activeCall.state === "ringing"
                      ? t.calls.ringing
                      : activeCall.state === "dialing"
                        ? t.calls.dialingState
                        : formatCallDuration(
                            Math.max(
                              0,
                              Math.floor(
                                (callTick - (activeCall.connectedAt ?? activeCall.startedAt)) /
                                  1000,
                              ),
                            ),
                          )}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                  <span dir="ltr" className="bidi-ltr font-mono tabular">
                    {activeCall.phoneNumber || t.calls.privateNumber}
                  </span>
                  <span>·</span>
                  <span>{t.calls.phoneAudioActive}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeCall.state === "ringing" ? (
                <>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => void api.calls.sendAction("reject")}
                  >
                    <PhoneOff />
                    {t.calls.reject}
                  </Button>
                  <Button
                    size="sm"
                    className="border border-[var(--ok-border)] bg-[var(--ok-solid)] text-white hover:opacity-90"
                    onClick={() => void api.calls.sendAction("answer")}
                  >
                    <Phone />
                    {t.calls.answer}
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => void api.calls.sendAction("end")}
                >
                  <PhoneOff />
                  {t.calls.endCall}
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="grid min-h-0 flex-1 gap-5 lg:grid-cols-[1fr_320px]">
          {/* Call History */}
          <section className="card-surface flex min-h-0 flex-col overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5">
                {filters.map((f) => {
                  const active = filter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors",
                        active
                          ? "border border-line-strong bg-surface text-fg shadow-xs"
                          : "text-muted hover:text-fg",
                      )}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute top-1/2 start-2.5 size-3.5 -translate-y-1/2 text-subtle" />
                <Input
                  dir="auto"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.calls.searchPlaceholder}
                  className="h-8 ps-8 text-[12.5px]"
                />
              </div>
            </div>

            <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
              {!connection.connected && callLog.length === 0 ? (
                <EmptyState
                  icon={Phone}
                  title={t.calls.disconnectedTitle}
                  description={t.calls.disconnectedDesc}
                />
              ) : filteredCalls.length === 0 ? (
                <EmptyState
                  icon={Phone}
                  title={callLogLoading ? t.calls.loadingTitle : t.calls.emptyTitle}
                  description={
                    callLog.length === 0 ? t.calls.emptyFreshDesc : t.calls.emptySearchDesc
                  }
                />
              ) : (
                filteredCalls.map((entry: CallLogEntry) => (
                  <div
                    key={entry.id}
                    className="group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-hover"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <CallDirectionIcon type={entry.callType} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            dir="auto"
                            className={cn(
                              "truncate text-[13.5px] font-medium",
                              entry.callType === "missed" || entry.callType === "rejected"
                                ? "text-danger"
                                : "text-fg",
                            )}
                          >
                            {entry.contactName || entry.phoneNumber || t.common.unknown}
                          </span>
                          {entry.callType === "rejected" && (
                            <Badge variant="danger">{t.calls.rejectedBadge}</Badge>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
                          <span dir="ltr" className="bidi-ltr selectable font-mono tabular">
                            {entry.phoneNumber || t.calls.privateNumber}
                          </span>
                          {entry.durationSec > 0 && (
                            <>
                              <span className="text-subtle">·</span>
                              <span dir="ltr" className="bidi-ltr font-mono tabular">
                                {formatCallDuration(entry.durationSec)}
                              </span>
                            </>
                          )}
                          <span className="text-subtle">·</span>
                          <Tooltip content={clockTime(entry.timestamp, lang)}>
                            <span>{timeAgo(entry.timestamp, now, lang)}</span>
                          </Tooltip>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 opacity-85 transition-opacity group-hover:opacity-100">
                      {entry.phoneNumber && (
                        <>
                          <CopyButton value={entry.phoneNumber} />
                          <Tooltip content={t.calls.sendSmsTooltip}>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={t.calls.sendSmsTooltip}
                              onClick={() =>
                                openSmsForRecipient(entry.phoneNumber, entry.contactName)
                              }
                            >
                              <MessageSquare className="size-3.5 text-accent" />
                            </Button>
                          </Tooltip>
                          <Tooltip content={t.calls.callOnPhoneTooltip}>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={!connection.connected || dialingBusy}
                              onClick={() => void placeCall(entry.phoneNumber)}
                            >
                              <Phone className="size-3.5 text-ok" />
                              {t.calls.callBtn}
                            </Button>
                          </Tooltip>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Dialpad Card */}
          <aside className="card-surface flex flex-col justify-between rounded-2xl p-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium tracking-[0.06em] text-subtle uppercase">
                  {t.calls.dialpadTitle}
                </span>
                {dialDraft && (
                  <button
                    type="button"
                    onClick={() => setDialDraft("")}
                    className="text-[11.5px] text-muted hover:text-fg"
                  >
                    {t.common.clear}
                  </button>
                )}
              </div>

              {/* Number Display + Backspace */}
              <div className="relative">
                <div className="flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-2 focus-within:border-[var(--accent-primary)]/50">
                  <input
                    dir="ltr"
                    value={dialDraft}
                    onChange={(e) =>
                      setDialDraft(e.target.value.replace(/[^\d+*#()\-\s]/g, "").slice(0, 32))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && dialDraft.trim()) {
                        e.preventDefault();
                        void placeCall(dialDraft);
                      }
                    }}
                    placeholder={t.calls.dialPlaceholder}
                    className="bidi-ltr w-full min-w-0 bg-transparent text-start font-mono text-[17px] font-semibold tracking-wide text-fg placeholder:text-[13px] placeholder:font-normal placeholder:text-subtle outline-none tabular"
                  />
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t.calls.backspaceAria}
                    disabled={!dialDraft}
                    onClick={backspaceDial}
                  >
                    <Delete />
                  </Button>
                </div>

                {/* Live Top-3 Contact Autocomplete */}
                {dialMatches.length > 0 && (
                  <div className="mt-1.5 divide-y divide-line overflow-hidden rounded-xl border border-line bg-elevated">
                    {dialMatches.map((c) => {
                      const primaryNum = c.phones[0]?.number ?? "";
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setDialDraft(primaryNum)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-start transition-colors hover:bg-hover"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <User className="size-3.5 shrink-0 text-accent" />
                            <span dir="auto" className="truncate text-[12px] font-medium text-fg">
                              {c.displayName}
                            </span>
                          </span>
                          <span dir="ltr" className="bidi-ltr shrink-0 font-mono text-[11px] text-muted tabular">
                            {primaryNum}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 3x4 Keypad (kept explicitly LTR for 1-2-3 / *-0-# layout) */}
              <div dir="ltr" className="bidi-ltr grid grid-cols-3 gap-2 pt-1">
                {KEYPAD.map((k) => (
                  <button
                    key={k.main}
                    type="button"
                    onClick={() => appendDialChar(k.main)}
                    onContextMenu={
                      k.main === "0"
                        ? (e) => {
                            e.preventDefault();
                            appendDialChar("+");
                          }
                        : undefined
                    }
                    className="flex h-12 flex-col items-center justify-center rounded-xl border border-line bg-elevated transition-colors hover:border-line-strong hover:bg-hover active:scale-[0.98]"
                  >
                    <span className="font-mono text-[16px] leading-none font-semibold text-fg">
                      {k.main}
                    </span>
                    {k.sub && (
                      <span
                        onClick={
                          k.main === "0"
                            ? (e) => {
                                e.stopPropagation();
                                appendDialChar("+");
                              }
                            : undefined
                        }
                        className="mt-0.5 font-mono text-[9.5px] tracking-widest text-subtle"
                      >
                        {k.sub}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {sims.length >= 2 && (
              <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl border border-line bg-canvas p-1">
                {sims.slice(0, 2).map((sim) => {
                  const selected = activeCallSim?.subscriptionId === sim.subscriptionId;
                  return (
                    <Tooltip key={sim.subscriptionId} content={sim.displayName}>
                      <button
                        type="button"
                        onClick={() => setPreferredCallSimId(sim.subscriptionId)}
                        className={cn(
                          "truncate rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-medium transition-colors",
                          selected
                            ? "border border-[var(--ok-border)] bg-ok-soft text-ok"
                            : "text-muted hover:text-fg",
                        )}
                      >
                        {fmt(t.common.simSlot, { slot: sim.slotIndex + 1 })} · {sim.displayName}
                      </button>
                    </Tooltip>
                  );
                })}
              </div>
            )}

            <Button
              size="lg"
              disabled={!connection.connected || !dialDraft.trim() || dialingBusy}
              onClick={() => void placeCall(dialDraft)}
              className={cn(
                "w-full border border-[var(--ok-border)] bg-[var(--ok-solid)] font-semibold text-white hover:opacity-90 disabled:border-line disabled:bg-elevated disabled:text-subtle",
                sims.length >= 2 ? "mt-2.5" : "mt-4",
              )}
            >
              <Phone className="size-4" />
              {dialingBusy ? t.calls.dialingBtn : t.calls.callOnPhoneBtn}
            </Button>
          </aside>
        </div>
      </div>
    </div>
  );
}
