import { QrCode, MonitorPlay, Repeat2 } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";

const STEP_ICONS = [MonitorPlay, QrCode, Repeat2] as const;

export function QuickStartSection() {
  const { t } = useLanguage();

  return (
    <section id="quickstart" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <span className="font-mono text-xs font-semibold tracking-wider text-[#818CF8] uppercase">
            {t.quickstart.eyebrow}
          </span>
          <h2 className="mt-2.5 text-3xl font-semibold tracking-tight text-[#F8FAFC] sm:text-4xl">
            {t.quickstart.title}
          </h2>
          <p className="mt-3 text-base text-[#A1A1AA]">{t.quickstart.subtitle}</p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
          {t.quickstart.steps.map((s, idx) => {
            const Icon = STEP_ICONS[idx] ?? MonitorPlay;
            return (
              <div
                key={s.step}
                className="seam-card relative flex flex-col justify-between rounded-2xl p-6"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-[#15161C] text-[#818CF8]">
                      <Icon className="h-5 w-5" strokeWidth={1.75} />
                    </span>
                    <span className="font-mono text-2xl font-semibold text-white/[0.16]">
                      {s.step}
                    </span>
                  </div>

                  <h3 className="mt-5 text-lg font-semibold text-[#F8FAFC]">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">{s.description}</p>
                </div>

                <div className="mt-5 border-t border-white/[0.06] pt-3 text-xs font-medium text-[#71717A]">
                  {s.detail}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
