import { useState } from "react";
import {
  ArrowUpRight,
  Cable,
  EyeOff,
  FileCheck2,
  FolderLock,
  KeyRound,
  LockOpen,
  Shield,
} from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import type { PermissionTier } from "@/i18n/content";
import { PROTOCOL_DOC_URL, RELEASE_WORKFLOW_URL } from "@/hooks/useGithubData";
import { cn } from "@/lib/utils";

const SECURITY_ICONS = [KeyRound, FolderLock, EyeOff] as const;

const TIER_STYLES: Record<PermissionTier, string> = {
  required: "border-[#10B981]/35 bg-[#10B981]/12 text-[#34D399]",
  recommended: "border-[#6366F1]/40 bg-[#6366F1]/14 text-[#A5B4FC]",
  optional: "border-white/[0.12] bg-white/[0.05] text-[#D4D4D8]",
};

export function TrustCenter() {
  const { t } = useLanguage();
  const [filter, setFilter] = useState<"all" | PermissionTier>("all");

  const filteredPermissions =
    filter === "all"
      ? t.trust.permissions.items
      : t.trust.permissions.items.filter((item) => item.tier === filter);

  const filterButtons: Array<{ id: "all" | PermissionTier; label: string }> = [
    { id: "all", label: t.trust.permissions.filters.all },
    { id: "required", label: t.trust.permissions.filters.required },
    { id: "recommended", label: t.trust.permissions.filters.recommended },
    { id: "optional", label: t.trust.permissions.filters.optional },
  ];

  return (
    <section
      id="trust"
      className="scroll-mt-20 border-t border-white/[0.08] bg-[#0B0D12]/60 py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Heading */}
        <div className="max-w-3xl">
          <span className="font-mono text-xs font-semibold tracking-wider text-[#34D399] uppercase">
            {t.trust.eyebrow}
          </span>
          <h2 className="mt-2.5 text-3xl font-semibold tracking-tight text-[#F8FAFC] sm:text-4xl">
            {t.trust.title}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#A1A1AA]">{t.trust.subtitle}</p>
        </div>

        {/* 3 Security Architecture Cards */}
        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          {t.trust.securityCards.map((card, idx) => {
            const Icon = SECURITY_ICONS[idx] ?? Shield;
            return (
              <div key={card.title} className="seam-card rounded-2xl p-6">
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-[#15161C] text-[#34D399]">
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#F8FAFC]">{card.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">{card.description}</p>
              </div>
            );
          })}
        </div>

        {/* Honest Public Wi-Fi Advisory */}
        <div className="mt-5 rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-300">
              <Cable className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-amber-300">
                  {t.trust.publicWifiNotice.badge}
                </span>
                <h3 className="text-sm font-semibold text-[#F8FAFC]">
                  {t.trust.publicWifiNotice.title}
                </h3>
              </div>
              <p className="mt-1.5 text-xs sm:text-[13.5px] leading-relaxed text-[#D4D4D8]">
                {t.trust.publicWifiNotice.description}
              </p>
            </div>
          </div>
        </div>

        {/* Interactive Android Permissions Explorer */}
        <div className="seam-card mt-10 rounded-2xl p-6 sm:p-7">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-xl">
              <h3 className="text-xl font-semibold text-[#F8FAFC]">
                {t.trust.permissions.title}
              </h3>
              <p className="mt-1.5 text-sm text-[#A1A1AA]">{t.trust.permissions.subtitle}</p>
            </div>

            {/* Filter pills */}
            <div
              role="tablist"
              aria-label="Filter permissions by requirement tier"
              className="flex flex-wrap gap-1.5 rounded-xl border border-white/[0.08] bg-[#09090B] p-1"
            >
              {filterButtons.map((btn) => {
                const selected = filter === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setFilter(btn.id)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      selected
                        ? "bg-[#1A1B23] text-[#F8FAFC] shadow-xs"
                        : "text-[#71717A] hover:text-[#E4E4E7]"
                    )}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Permissions rows */}
          <div className="mt-6 divide-y divide-white/[0.07] border-t border-white/[0.07]">
            {filteredPermissions.map((entry) => (
              <div
                key={entry.id}
                className="grid grid-cols-1 gap-4 py-5 lg:grid-cols-12 lg:items-start"
              >
                {/* Feature + Tier Badge */}
                <div className="lg:col-span-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10.5px] font-medium",
                        TIER_STYLES[entry.tier]
                      )}
                    >
                      {t.trust.permissions.tierLabels[entry.tier]}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-[#F8FAFC]">
                    {entry.feature}
                  </div>
                </div>

                {/* Exact Manifest Constants */}
                <div className="flex flex-wrap gap-1.5 lg:col-span-4">
                  {entry.permissions.map((perm) => (
                    <code
                      key={perm}
                      dir="ltr"
                      className="bidi-ltr rounded-md border border-white/[0.08] bg-[#09090B] px-2 py-1 font-mono text-[11px] text-[#CBD5E1]"
                    >
                      {perm}
                    </code>
                  ))}
                </div>

                {/* Plain-language explanation + graceful fallback */}
                <div className="space-y-1.5 lg:col-span-5">
                  <p className="text-xs sm:text-[13px] leading-relaxed text-[#D4D4D8]">
                    {entry.why}
                  </p>
                  <p className="text-xs text-[#71717A]">
                    <strong className="font-medium text-[#A1A1AA]">
                      {t.trust.permissions.ifSkippedPrefix}
                    </strong>{" "}
                    {entry.ifSkipped}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Highlighted Callout: Android 13+ Restricted Settings Sideload Guide */}
        <div className="mt-8 rounded-2xl border border-[#6366F1]/35 bg-gradient-to-b from-[#131422] to-[#0E0F16] p-6 sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#6366F1]/40 bg-[#6366F1]/15 px-3 py-0.5 font-mono text-[11px] font-semibold text-[#C7D2FE]">
              <LockOpen className="h-3 w-3" strokeWidth={1.75} />
              {t.trust.restrictedSettings.badge}
            </span>
          </div>
          <h3 className="mt-3 text-lg sm:text-xl font-semibold text-[#F8FAFC]">
            {t.trust.restrictedSettings.title}
          </h3>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#A1A1AA]">
            {t.trust.restrictedSettings.subtitle}
          </p>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {t.trust.restrictedSettings.steps.map((step) => (
              <div
                key={step.num}
                className="rounded-xl border border-white/[0.08] bg-[#09090B]/85 p-4"
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#6366F1]/20 font-mono text-xs font-semibold text-[#A5B4FC]">
                    {step.num}
                  </span>
                  <h4 className="text-sm font-semibold text-[#F8FAFC]">{step.title}</h4>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#A1A1AA]">{step.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Verifiable Open-Source Pipeline bar */}
        <div className="seam-card mt-6 flex flex-col justify-between gap-4 rounded-2xl p-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-[#15161C] text-[#818CF8]">
              <FileCheck2 className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F8FAFC]">{t.trust.verifiable.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                {t.trust.verifiable.description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href={RELEASE_WORKFLOW_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#15161C] px-3.5 py-2 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.2]"
            >
              <span>{t.trust.verifiable.ctaWorkflow}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#71717A]" strokeWidth={1.75} />
            </a>
            <a
              href={PROTOCOL_DOC_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#15161C] px-3.5 py-2 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.2]"
            >
              <span>{t.trust.verifiable.ctaProtocol}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#71717A]" strokeWidth={1.75} />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
