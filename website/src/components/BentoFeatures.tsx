import { useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BellRing,
  Bluetooth,
  Cable,
  Check,
  ClipboardCheck,
  Copy,
  FileUp,
  FolderOpen,
  MonitorSmartphone,
  PhoneIncoming,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import { cn } from "@/lib/utils";
import { SeamLogo } from "./SeamLogo";
import { SpotlightCard } from "./SpotlightCard";

const TRANSPORT_ACCENTS = {
  usb: {
    icon: Cable,
    pillActive: "border-[#10B981]/50 bg-[#10B981]/15 text-[#34D399]",
    dot: "bg-[#10B981]",
    badge: "border-[#10B981]/30 bg-[#10B981]/10 text-[#34D399]",
  },
  wifi: {
    icon: Wifi,
    pillActive: "border-[#06B6D4]/50 bg-[#06B6D4]/15 text-[#22D3EE]",
    dot: "bg-[#06B6D4]",
    badge: "border-[#06B6D4]/30 bg-[#06B6D4]/10 text-[#22D3EE]",
  },
  bluetooth: {
    icon: Bluetooth,
    pillActive: "border-[#3B82F6]/50 bg-[#3B82F6]/15 text-[#60A5FA]",
    dot: "bg-[#3B82F6]",
    badge: "border-[#3B82F6]/30 bg-[#3B82F6]/10 text-[#60A5FA]",
  },
} as const;

export function BentoFeatures() {
  const { t } = useLanguage();

  // Interactive Toast Demo state
  const [otpCopied, setOtpCopied] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replySent, setReplySent] = useState(false);
  const [toastDismissed, setToastDismissed] = useState(false);

  // Interactive Multi-Transport Switcher state
  const [transportId, setTransportId] = useState<"usb" | "wifi" | "bluetooth">("usb");

  // Interactive Call & SIM preview state
  const [ringerSilenced, setRingerSilenced] = useState(false);
  const [activeSim, setActiveSim] = useState<1 | 2>(1);

  // Interactive Clipboard preview state
  const [clipCopied, setClipCopied] = useState(false);

  const activeTransport =
    t.bento.transportCard.options.find((o) => o.id === transportId) ??
    t.bento.transportCard.options[0]!;
  const transportStyle = TRANSPORT_ACCENTS[activeTransport.id];

  async function handleCopyOtp() {
    try {
      await navigator.clipboard.writeText(t.bento.toastCard.otpCode);
    } catch {
      // ignore clipboard permissions in preview
    }
    setOtpCopied(true);
    window.setTimeout(() => setOtpCopied(false), 2400);
  }

  function handleSendReply(e: FormEvent) {
    e.preventDefault();
    if (!replyText.trim()) return;
    setReplySent(true);
    setReplyOpen(false);
    setReplyText("");
  }

  function resetToastDemo() {
    setToastDismissed(false);
    setOtpCopied(false);
    setReplyOpen(false);
    setReplyText("");
    setReplySent(false);
  }

  async function handleCopyClipSample() {
    try {
      await navigator.clipboard.writeText(t.bento.clipboardCard.sampleEn);
    } catch {
      // ignore
    }
    setClipCopied(true);
    window.setTimeout(() => setClipCopied(false), 2000);
  }

  return (
    <section id="features" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Section Heading */}
        <div className="max-w-2xl">
          <span className="font-mono text-xs font-semibold tracking-wider text-[#818CF8] uppercase">
            {t.bento.eyebrow}
          </span>
          <h2 className="mt-2.5 text-3xl font-semibold tracking-tight text-[#F8FAFC] sm:text-4xl">
            {t.bento.title}
          </h2>
          <p className="mt-3 text-base text-[#A1A1AA]">{t.bento.subtitle}</p>
        </div>

        {/* Bento Grid */}
        <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* CARD 1: Live Notifications, Auto-OTP & Inline Reply (7 cols) */}
          <SpotlightCard className="flex flex-col justify-between p-6 sm:p-7 lg:col-span-7">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-[#818CF8]">
                <BellRing className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{t.bento.toastCard.tag}</span>
              </div>
              <h3 className="mt-2.5 text-xl font-semibold text-[#F8FAFC]">
                {t.bento.toastCard.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                {t.bento.toastCard.description}
              </p>
            </div>

            {/* Interactive Mock Desktop Toast Window */}
            <div className="mt-6 rounded-xl border border-white/[0.07] bg-[#09090B] p-4 sm:p-5">
              <AnimatePresence mode="wait">
                {toastDismissed ? (
                  <motion.div
                    key="dismissed"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="flex flex-col sm:flex-row items-center justify-between gap-3 py-5 px-2 text-center sm:text-start"
                  >
                    <span className="text-xs text-[#A1A1AA]">{t.bento.toastCard.dismissedState}</span>
                    <button
                      type="button"
                      onClick={resetToastDemo}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#15161C] px-3 py-1.5 text-xs font-medium text-[#E4E4E7] hover:border-white/[0.2] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>{t.bento.toastCard.resetDemo}</span>
                    </button>
                  </motion.div>
                ) : (
                  <motion.div
                    key="toast"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="relative overflow-hidden rounded-xl border border-white/[0.12] bg-[#0E0E12] p-4 shadow-lg"
                  >
                    {/* Top 2px countdown progress accent */}
                    <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#6366F1] via-[#818CF8] to-[#10B981]" />

                    {/* Toast Header */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <SeamLogo size={20} />
                        <span className="text-xs font-medium text-[#E4E4E7]">
                          {t.bento.toastCard.appBadge}
                        </span>
                        <span className="text-[11px] text-[#71717A]">
                          · {t.bento.toastCard.timeLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setToastDismissed(true)}
                        aria-label={t.bento.toastCard.dismissBtn}
                        className="rounded-md p-1 text-[#71717A] transition-colors hover:bg-white/[0.06] hover:text-[#E4E4E7] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>

                    {/* Toast Content */}
                    <div className="mt-2.5">
                      <div className="text-xs font-semibold text-[#F8FAFC]" dir="auto">
                        {t.bento.toastCard.sender}
                      </div>
                      <p
                        dir="auto"
                        className="mt-1 text-[13.5px] leading-snug text-[#D4D4D8]"
                      >
                        {t.bento.toastCard.bodyText}
                      </p>
                    </div>

                    {/* Toast Action Row */}
                    <div className="mt-3.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyOtp}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer",
                          otpCopied
                            ? "border-[#10B981]/50 bg-[#10B981]/15 text-[#34D399]"
                            : "border-[#6366F1]/40 bg-[#6366F1]/15 text-[#C7D2FE] hover:bg-[#6366F1]/25"
                        )}
                      >
                        {otpCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5" strokeWidth={2} />
                            <span>{t.bento.toastCard.otpCopiedBtn}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span className="font-mono">{t.bento.toastCard.copyOtpBtn}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setReplySent(false);
                          setReplyOpen((v) => !v);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#16161C] px-3 py-1.5 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.2] cursor-pointer"
                      >
                        <Send className="h-3 w-3" strokeWidth={1.75} />
                        <span>{t.bento.toastCard.replyBtn}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setToastDismissed(true)}
                        className="inline-flex items-center rounded-lg px-2.5 py-1.5 text-xs text-[#71717A] transition-colors hover:text-[#E4E4E7] cursor-pointer"
                      >
                        {t.bento.toastCard.dismissBtn}
                      </button>

                      {replySent && (
                        <span className="ms-auto inline-flex items-center gap-1 text-xs font-medium text-[#34D399]">
                          <Check className="h-3.5 w-3.5" strokeWidth={2} />
                          {t.bento.toastCard.sentBadge}
                        </span>
                      )}
                    </div>

                    {/* Expandable Inline Direct Reply */}
                    <AnimatePresence>
                      {replyOpen && (
                        <motion.form
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          onSubmit={handleSendReply}
                          className="mt-3 flex items-center gap-2 overflow-hidden border-t border-white/[0.08] pt-3"
                        >
                          <input
                            type="text"
                            dir="auto"
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            placeholder={t.bento.toastCard.replyPlaceholder}
                            className="min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-[#15161C] px-3 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#71717A] focus:border-[#6366F1] focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1 rounded-lg bg-[#6366F1] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#6E73FF] cursor-pointer"
                          >
                            <span>{t.bento.toastCard.sendBtn}</span>
                          </button>
                        </motion.form>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}
              </AnimatePresence>

              <p className="mt-2.5 text-[11.5px] text-[#71717A]">{t.bento.toastCard.autoCopyHint}</p>
            </div>
          </SpotlightCard>

          {/* CARD 2: Multi-Transport Auto-Switching (5 cols) */}
          <SpotlightCard className="flex flex-col justify-between p-6 sm:p-7 lg:col-span-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-[#34D399]">
                <Cable className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{t.bento.transportCard.tag}</span>
              </div>
              <h3 className="mt-2.5 text-xl font-semibold text-[#F8FAFC]">
                {t.bento.transportCard.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                {t.bento.transportCard.description}
              </p>
            </div>

            {/* Interactive Transport Mode Selector */}
            <div className="mt-6 rounded-xl border border-white/[0.07] bg-[#09090B] p-4">
              <div
                role="tablist"
                aria-label="Transport modes"
                className="grid grid-cols-3 gap-1.5 rounded-lg border border-white/[0.07] bg-[#111115] p-1"
              >
                {t.bento.transportCard.options.map((opt) => {
                  const style = TRANSPORT_ACCENTS[opt.id];
                  const Icon = style.icon;
                  const active = opt.id === activeTransport.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTransportId(opt.id)}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-xs font-medium transition-all cursor-pointer",
                        active
                          ? style.pillActive
                          : "border-transparent text-[#A1A1AA] hover:text-[#F8FAFC]"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTransport.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  className="mt-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] bidi-ltr",
                        transportStyle.badge
                      )}
                    >
                      <span className={cn("h-1.5 w-1.5 rounded-full", transportStyle.dot)} />
                      {activeTransport.badge}
                    </span>
                    <span className="font-mono text-xs text-[#E4E4E7] bidi-ltr tabular">
                      {t.bento.transportCard.latencyLabel}:{" "}
                      <strong className="text-[#F8FAFC]">{activeTransport.latency}</strong>
                    </span>
                  </div>

                  <div className="rounded-lg border border-white/[0.06] bg-[#111115] px-3 py-2">
                    <div className="text-[11px] text-[#71717A]">
                      {t.bento.transportCard.endpointLabel}
                    </div>
                    <div className="mt-0.5 font-mono text-xs text-[#E4E4E7] bidi-ltr">
                      {activeTransport.endpoint}
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-[#A1A1AA]">
                    {activeTransport.summary}
                  </p>

                  <div className="border-t border-white/[0.06] pt-2.5 text-[11.5px] text-[#D4D4D8]">
                    <span className="text-[#71717A]">{t.bento.transportCard.profileLabel}: </span>
                    {activeTransport.throughput}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </SpotlightCard>

          {/* CARD 3: High-Speed File Streaming (4 cols) */}
          <SpotlightCard className="flex flex-col justify-between p-6 lg:col-span-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-[#22D3EE]">
                <FileUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{t.bento.filesCard.tag}</span>
              </div>
              <h3 className="mt-2.5 text-lg font-semibold text-[#F8FAFC]">
                {t.bento.filesCard.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                {t.bento.filesCard.description}
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-xs font-medium text-[#F8FAFC] bidi-ltr">
                  {t.bento.filesCard.fileName}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-[#34D399] bidi-ltr tabular">
                  {t.bento.filesCard.speedLabel}
                </span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#71717A] bidi-ltr">
                {t.bento.filesCard.fileMeta}
              </div>

              {/* Progress bar */}
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <div className="h-full w-[86%] rounded-full bg-gradient-to-r from-[#6366F1] to-[#10B981]" />
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="rounded bg-white/[0.05] px-2 py-0.5 font-mono text-[10.5px] text-[#A1A1AA] bidi-ltr">
                  {t.bento.filesCard.protocolBadge}
                </span>
                <div className="flex items-center gap-1.5 text-[11px] text-[#D4D4D8]">
                  <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#15161C] px-2 py-0.5">
                    <FolderOpen className="h-3 w-3 text-[#818CF8]" strokeWidth={1.75} />
                    {t.bento.filesCard.openFolder}
                  </span>
                </div>
              </div>
            </div>
          </SpotlightCard>

          {/* CARD 4: Live Call Controls & Dual-SIM SMS (4 cols) */}
          <SpotlightCard className="flex flex-col justify-between p-6 lg:col-span-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-[#A5B4FC]">
                <PhoneIncoming className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{t.bento.callsSmsCard.tag}</span>
              </div>
              <h3 className="mt-2.5 text-lg font-semibold text-[#F8FAFC]">
                {t.bento.callsSmsCard.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                {t.bento.callsSmsCard.description}
              </p>
            </div>

            <div className="mt-6 space-y-2.5 rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5">
              {/* Caller row */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#F8FAFC]" dir="auto">
                    {t.bento.callsSmsCard.callerName}
                  </div>
                  <div className="text-[11px] text-[#34D399]">{t.bento.callsSmsCard.callerSub}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRingerSilenced((v) => !v)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                      ringerSilenced
                        ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                        : "border-white/[0.1] bg-[#15161C] text-[#D4D4D8] hover:border-white/[0.2]"
                    )}
                  >
                    {ringerSilenced ? (
                      <VolumeX className="h-3 w-3" strokeWidth={1.75} />
                    ) : (
                      <Volume2 className="h-3 w-3" strokeWidth={1.75} />
                    )}
                    <span>{t.bento.callsSmsCard.silence}</span>
                  </button>
                  <span className="rounded-lg bg-[#10B981]/20 border border-[#10B981]/40 px-2 py-1 text-[11px] font-medium text-[#34D399]">
                    {t.bento.callsSmsCard.answer}
                  </span>
                </div>
              </div>

              {/* Dual-SIM Switcher mini row */}
              <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                <div className="inline-flex rounded-md border border-white/[0.07] bg-[#111115] p-0.5 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => setActiveSim(1)}
                    className={cn(
                      "rounded px-2 py-0.5 transition-colors cursor-pointer",
                      activeSim === 1 ? "bg-[#1A1B23] text-[#F8FAFC]" : "text-[#71717A]"
                    )}
                  >
                    {t.bento.callsSmsCard.sim1}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSim(2)}
                    className={cn(
                      "rounded px-2 py-0.5 transition-colors cursor-pointer",
                      activeSim === 2 ? "bg-[#1A1B23] text-[#F8FAFC]" : "text-[#71717A]"
                    )}
                  >
                    {t.bento.callsSmsCard.sim2}
                  </button>
                </div>
                <span className="truncate text-[11px] text-[#A1A1AA]" dir="auto">
                  {t.bento.callsSmsCard.smsPreview}
                </span>
              </div>
            </div>
          </SpotlightCard>

          {/* CARD 5: Low-Latency Screen Mirroring (4 cols) */}
          <SpotlightCard className="flex flex-col justify-between p-6 lg:col-span-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-[#F59E0B]">
                <MonitorSmartphone className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{t.bento.mirrorCard.tag}</span>
              </div>
              <h3 className="mt-2.5 text-lg font-semibold text-[#F8FAFC]">
                {t.bento.mirrorCard.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                {t.bento.mirrorCard.description}
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5">
              <div className="flex flex-wrap gap-1.5">
                {t.bento.mirrorCard.badges.map((badge) => (
                  <span
                    key={badge}
                    className="rounded-md border border-white/[0.08] bg-[#14151B] px-2 py-0.5 text-[11px] font-medium text-[#E4E4E7]"
                  >
                    {badge}
                  </span>
                ))}
              </div>
              <div
                dir="ltr"
                className="bidi-ltr mt-3 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#111115] px-2.5 py-2 font-mono text-[11px] text-[#A1A1AA]"
              >
                {t.bento.mirrorCard.commandPreview}
              </div>
            </div>
          </SpotlightCard>

          {/* CARD 6: Respectful Clipboard & BiDi RTL/LTR Polish (12 cols) */}
          <SpotlightCard className="p-6 sm:p-7 lg:col-span-12">
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <div className="flex items-center gap-2 text-xs font-mono text-[#818CF8]">
                  <ClipboardCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{t.bento.clipboardCard.tag}</span>
                </div>
                <h3 className="mt-2.5 text-xl font-semibold text-[#F8FAFC]">
                  {t.bento.clipboardCard.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                  {t.bento.clipboardCard.description}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7">
                {/* LTR technical snippet */}
                <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#09090B] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-[#6366F1]/30 bg-[#6366F1]/10 px-2 py-0.5 text-[10.5px] font-medium text-[#A5B4FC]">
                      {t.bento.clipboardCard.optInBadge}
                    </span>
                    <span className="font-mono text-[10.5px] text-[#71717A] bidi-ltr">
                      dir=&quot;auto&quot; · LTR
                    </span>
                  </div>
                  <code
                    dir="auto"
                    className="mt-3 block font-mono text-xs text-[#E4E4E7] break-all"
                  >
                    {t.bento.clipboardCard.sampleEn}
                  </code>
                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={handleCopyClipSample}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#15161C] px-2.5 py-1 text-xs font-medium text-[#E4E4E7] hover:border-white/[0.2] cursor-pointer"
                    >
                      {clipCopied ? (
                        <>
                          <Check className="h-3 w-3 text-[#34D399]" strokeWidth={2} />
                          <span className="text-[#34D399]">{t.meta.copied}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" strokeWidth={1.75} />
                          <span>{t.bento.clipboardCard.copyBtn}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* RTL Persian snippet */}
                <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#09090B] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[10.5px] font-medium text-[#34D399]">
                      فارسی · RTL
                    </span>
                    <span className="font-mono text-[10.5px] text-[#71717A] bidi-ltr">
                      dir=&quot;auto&quot; · RTL
                    </span>
                  </div>
                  <p
                    dir="rtl"
                    className="mt-3 text-right text-sm font-medium text-[#F8FAFC]"
                    style={{ fontFamily: '"Vazirmatn", var(--font-sans)' }}
                  >
                    {t.bento.clipboardCard.sampleFa}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-[#71717A]">
                    <span className="font-mono bidi-ltr">Quick Settings Tile</span>
                    <span className="font-mono bidi-ltr">Share → Copy to PC</span>
                  </div>
                </div>
              </div>
            </div>
          </SpotlightCard>
        </div>
      </div>
    </section>
  );
}
