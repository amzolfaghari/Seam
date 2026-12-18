import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, KeyRound, X } from "lucide-react";
import { useEffect } from "react";
import { CopyButton } from "@/components/common/CopyButton";
import { EmojiText } from "@/components/common/EmojiText";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { clockTime } from "@/lib/utils";
import { useApp } from "@/store/app";

const AUTO_HIDE_MS = 90_000;

/** Pinned spotlight for the most recent OTP code. */
export function OtpBanner() {
  const { lang, t } = useI18n();
  const otp = useApp((s) => s.otp);
  const setOtp = useApp((s) => s.setOtp);

  useEffect(() => {
    if (!otp) return;
    const remaining = AUTO_HIDE_MS - (Date.now() - otp.ts);
    const id = window.setTimeout(() => setOtp(null), Math.max(remaining, 0));
    return () => window.clearTimeout(id);
  }, [otp, setOtp]);

  return (
    <AnimatePresence initial={false}>
      {otp && (
        <motion.div
          key={otp.ts}
          initial={{ opacity: 0, y: -8, height: 0 }}
          animate={{ opacity: 1, y: 0, height: "auto" }}
          exit={{ opacity: 0, y: -8, height: 0 }}
          transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
          className="overflow-hidden"
        >
          <div className="relative mx-8 mt-5 overflow-hidden rounded-xl border border-[var(--accent-border)] bg-accent-soft">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/50 to-transparent" />
            <div className="flex items-center gap-5 px-5 py-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-surface">
                <KeyRound className="size-[18px] text-accent" strokeWidth={1.75} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[12px] text-muted">
                  <span className="font-medium text-fg">{t.notifications.otpTitle}</span>
                  <span>·</span>
                  <span dir="auto" className="truncate">
                    <EmojiText text={otp.title ? `${otp.appName} — ${otp.title}` : otp.appName} />
                  </span>
                  <span>·</span>
                  <span dir="ltr" className="bidi-ltr font-mono tabular">
                    {clockTime(otp.ts, lang)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-4">
                  <motion.span
                    dir="ltr"
                    initial={{ letterSpacing: "0.6em", opacity: 0 }}
                    animate={{ letterSpacing: "0.22em", opacity: 1 }}
                    transition={{ duration: 0.45, ease: "easeOut" }}
                    className="bidi-ltr selectable font-mono text-[30px] leading-none font-medium text-fg tabular"
                  >
                    {otp.code}
                  </motion.span>
                  {otp.copied && (
                    <span className="inline-flex items-center gap-1 text-[12px] text-ok">
                      <CheckCircle2 className="size-3.5" />
                      {t.notifications.otpAutoCopied}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <CopyButton value={otp.code} label={t.common.copy} variant="accent" />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.notifications.otpDismissAria}
                  onClick={() => setOtp(null)}
                >
                  <X />
                </Button>
              </div>
            </div>
            <motion.div
              className="h-[2px] origin-left rtl:origin-right bg-accent/45"
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: AUTO_HIDE_MS / 1000, ease: "linear" }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
