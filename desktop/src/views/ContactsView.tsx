import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, MessageSquare, Phone, RefreshCw, Search, Star, Users } from "lucide-react";
import { CopyButton } from "@/components/common/CopyButton";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip } from "@/components/ui/tooltip";
import { useI18n } from "@/i18n/useI18n";
import { api } from "@/lib/ipc";
import { normalizeDigits } from "@/lib/otp";
import type { ContactEntry } from "@/lib/types";
import { cn, hueFor } from "@/lib/utils";
import { useApp } from "@/store/app";

type ContactFilter = "all" | "favorites";

function normalizePhoneSearch(input: string): string {
  return normalizeDigits(input).replace(/[^\d+]/g, "");
}

function ContactAvatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  const hue = hueFor(name || "Seam");
  return (
    <div
      style={{
        backgroundColor: `hsl(${hue} 62% 48% / var(--monogram-bg-a))`,
        borderColor: `hsl(${hue} 68% 55% / var(--monogram-border-a))`,
        color: `hsl(${hue} 78% var(--monogram-fg-l))`,
      }}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full border font-semibold",
        size === "lg" ? "size-14 text-[18px]" : "size-9 text-[12px]",
      )}
    >
      {initials || "?"}
    </div>
  );
}

export function ContactsView() {
  const { t, fmt, err } = useI18n();
  const connection = useApp((s) => s.connection);
  const contacts = useApp((s) => s.contacts);
  const sims = useApp((s) => s.smsSims);
  const preferredCallSimId = useApp((s) => s.preferredCallSimId);
  const setPreferredCallSimId = useApp((s) => s.setPreferredCallSimId);
  const contactsLoading = useApp((s) => s.contactsLoading);
  const setContactsLoading = useApp((s) => s.setContactsLoading);
  const contactsPermissionMissing = useApp((s) => s.contactsPermissionMissing);
  const setDialDraft = useApp((s) => s.setDialDraft);
  const openSmsForRecipient = useApp((s) => s.openSmsForRecipient);
  const setView = useApp((s) => s.setView);
  const toast = useApp((s) => s.toast);

  const [filter, setFilter] = useState<ContactFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [callingNumber, setCallingNumber] = useState<string | null>(null);

  const refreshContacts = useCallback(async () => {
    if (!connection.connected) return;
    setContactsLoading(true);
    try {
      await api.calls.requestContacts();
    } catch (e) {
      setContactsLoading(false);
      toast("error", err(e));
    }
  }, [connection.connected, err, setContactsLoading, toast]);

  useEffect(() => {
    if (connection.connected && useApp.getState().contacts.length === 0) {
      void refreshContacts();
    }
  }, [connection.connected, refreshContacts]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = normalizePhoneSearch(q);
    return contacts.filter((c) => {
      if (filter === "favorites" && !c.starred) return false;
      if (!q) return true;
      if (c.displayName.toLowerCase().includes(q)) return true;
      return c.phones.some((p) => {
        if (p.number.toLowerCase().includes(q)) return true;
        return qDigits.length > 0 && normalizePhoneSearch(p.number).includes(qDigits);
      });
    });
  }, [contacts, filter, search]);

  useEffect(() => {
    const first = filteredContacts[0];
    if (!first) {
      setSelectedId("");
      return;
    }
    if (!selectedId || !filteredContacts.some((c) => c.id === selectedId)) {
      setSelectedId(first.id);
    }
  }, [filteredContacts, selectedId]);

  const selectedContact: ContactEntry | null = useMemo(
    () => filteredContacts.find((c) => c.id === selectedId) ?? null,
    [filteredContacts, selectedId],
  );

  const activeCallSim = useMemo(() => {
    if (sims.length < 2) return null;
    return sims.find((sim) => sim.subscriptionId === preferredCallSimId) ?? sims[0] ?? null;
  }, [preferredCallSimId, sims]);
  const callSimId = activeCallSim?.subscriptionId ?? null;

  const handleCall = async (phone: string) => {
    if (!connection.connected) {
      toast("error", t.contacts.connectFirst);
      return;
    }
    setCallingNumber(phone);
    try {
      await api.calls.sendAction("dial", phone, callSimId);
      toast(
        "info",
        activeCallSim
          ? fmt(t.contacts.callingViaSim, { number: phone, slot: activeCallSim.slotIndex + 1 })
          : fmt(t.contacts.callingPhone, { number: phone }),
      );
    } catch (e) {
      toast("error", err(e));
    } finally {
      setCallingNumber(null);
    }
  };

  const translatePhoneLabel = (raw: string) => {
    const lower = raw.trim().toLowerCase();
    if (lower === "mobile") return t.contacts.labels.mobile;
    if (lower === "home") return t.contacts.labels.home;
    if (lower === "work") return t.contacts.labels.work;
    if (lower === "main") return t.contacts.labels.main;
    if (lower === "other") return t.contacts.labels.other;
    return raw;
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={t.contacts.title}
        description={t.contacts.description}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="neutral">{fmt(t.contacts.countBadge, { count: contacts.length })}</Badge>
            <Button
              variant="secondary"
              size="sm"
              disabled={!connection.connected || contactsLoading}
              onClick={() => void refreshContacts()}
            >
              <RefreshCw className={cn(contactsLoading && "animate-spin")} />
              {t.common.refresh}
            </Button>
          </div>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-8 py-6">
        {contactsPermissionMissing && (
          <div className="mb-4 flex items-center gap-3 rounded-xl border border-[var(--warn-border)] bg-warn-soft px-4 py-3 text-[12.5px] text-fg">
            <AlertTriangle className="size-4 shrink-0 text-warn" />
            <span>{t.contacts.permissionMissing}</span>
          </div>
        )}

        {/* Filter & Search Toolbar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="card-surface inline-flex rounded-lg p-0.5">
            {(
              [
                { id: "all", label: t.contacts.filters.all },
                { id: "favorites", label: t.contacts.filters.favorites },
              ] as Array<{ id: ContactFilter; label: string }>
            ).map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-medium transition-colors",
                    active
                      ? "border border-line-strong bg-elevated text-fg shadow-xs"
                      : "text-muted hover:text-fg",
                  )}
                >
                  {opt.id === "favorites" && <Star className="size-3 text-warn" />}
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 start-2.5 size-3.5 -translate-y-1/2 text-subtle" />
            <Input
              dir="auto"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.contacts.searchPlaceholder}
              className="ps-8"
            />
          </div>
        </div>

        {/* Master-Detail Split */}
        <div className="grid min-h-0 flex-1 gap-5 md:grid-cols-[320px_1fr]">
          {/* Contact List */}
          <section className="card-surface flex min-h-0 flex-col overflow-hidden rounded-2xl">
            <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
              {!connection.connected && contacts.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title={t.contacts.disconnectedTitle}
                  description={t.contacts.disconnectedDesc}
                />
              ) : filteredContacts.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title={contactsLoading ? t.contacts.loadingTitle : t.contacts.emptyTitle}
                  description={
                    contacts.length === 0 ? t.contacts.emptyFreshDesc : t.contacts.emptySearchDesc
                  }
                />
              ) : (
                filteredContacts.map((c) => {
                  const selected = c.id === selectedId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedId(c.id)}
                      className={cn(
                        "flex w-full items-center gap-3 px-4 py-3 text-start transition-colors",
                        selected ? "bg-accent-soft" : "hover:bg-hover",
                      )}
                    >
                      <ContactAvatar name={c.displayName} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span dir="auto" className="truncate text-[13.5px] font-medium text-fg">
                            {c.displayName}
                          </span>
                          {c.starred && <Star className="size-3 shrink-0 fill-warn text-warn" />}
                        </div>
                        <div
                          dir="ltr"
                          className="bidi-ltr mt-0.5 truncate text-start font-mono text-[11.5px] text-muted tabular"
                        >
                          {c.phones[0]?.number ?? ""}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* Contact Detail Card */}
          <section className="card-surface flex min-h-0 flex-col overflow-y-auto rounded-2xl p-6">
            {selectedContact ? (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
                  <div className="flex min-w-0 items-center gap-4">
                    <ContactAvatar name={selectedContact.displayName} size="lg" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2
                          dir="auto"
                          className="selectable truncate text-[18px] font-semibold text-fg"
                        >
                          {selectedContact.displayName}
                        </h2>
                        {selectedContact.starred && (
                          <Badge variant="warn">
                            <Star className="fill-current" />
                            {t.contacts.favoriteBadge}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-[12px] text-muted">
                        {selectedContact.phones.length === 1
                          ? t.contacts.phoneCountOne
                          : fmt(t.contacts.phoneCountMany, {
                              count: selectedContact.phones.length,
                            })}
                      </p>
                    </div>
                  </div>

                  {selectedContact.phones[0]?.number && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setDialDraft(selectedContact.phones[0]?.number ?? "");
                        setView("calls");
                      }}
                    >
                      {t.contacts.openInDialpad}
                    </Button>
                  )}
                </div>

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-medium tracking-[0.06em] text-subtle uppercase">
                      {t.contacts.phoneNumbersHeading}
                    </div>
                    {sims.length >= 2 && (
                      <div className="inline-flex items-center gap-0.5 rounded-lg border border-line bg-canvas p-0.5">
                        {sims.slice(0, 2).map((sim) => {
                          const selected = activeCallSim?.subscriptionId === sim.subscriptionId;
                          return (
                            <Tooltip key={sim.subscriptionId} content={sim.displayName}>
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
                  </div>
                  <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-canvas/60">
                    {selectedContact.phones.map((phone, idx) => (
                      <div
                        key={`${phone.number}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-subtle">
                            {translatePhoneLabel(phone.label)}
                          </div>
                          <div
                            dir="ltr"
                            className="bidi-ltr selectable mt-0.5 text-start font-mono text-[14px] font-medium text-fg tabular"
                          >
                            {phone.number}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <CopyButton value={phone.number} label={t.common.copy} />
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              openSmsForRecipient(phone.number, selectedContact.displayName)
                            }
                          >
                            <MessageSquare className="size-3.5 text-accent" />
                            {t.contacts.messageBtn}
                          </Button>
                          <Button
                            size="sm"
                            disabled={!connection.connected || callingNumber === phone.number}
                            onClick={() => void handleCall(phone.number)}
                            className="border border-[var(--ok-border)] bg-ok-soft text-ok hover:bg-[var(--ok-solid)] hover:text-white"
                          >
                            <Phone className="size-3.5" />
                            {callingNumber === phone.number
                              ? t.contacts.dialingBtn
                              : t.contacts.callOnPhoneBtn}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <EmptyState
                icon={Users}
                title={t.contacts.selectTitle}
                description={t.contacts.selectDesc}
              />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
