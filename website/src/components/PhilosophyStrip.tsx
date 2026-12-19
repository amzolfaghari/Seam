import { Cpu, Lock, Network, ShieldOff } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";

const ICONS = [Network, ShieldOff, Lock, Cpu] as const;

export function PhilosophyStrip() {
  const { t } = useLanguage();

  return (
    <section
      aria-label="Architecture philosophy"
      className="border-y border-white/[0.08] bg-[#0B0D12]/80"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 divide-y divide-white/[0.08] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
          {t.philosophy.items.map((item, idx) => {
            const Icon = ICONS[idx] ?? Network;
            return (
              <div
                key={item.metric}
                className="flex flex-col gap-2 py-7 sm:px-5 first:sm:ps-0 last:sm:pe-0 lg:border-e lg:border-white/[0.08] lg:last:border-e-0"
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#111115] text-[#818CF8]">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <span className="font-mono text-sm font-semibold tracking-tight text-[#F8FAFC] bidi-ltr">
                    {item.metric}
                  </span>
                </div>
                <h2 className="mt-1 text-[15px] font-semibold text-[#F8FAFC]">{item.title}</h2>
                <p className="text-[13.5px] leading-relaxed text-[#A1A1AA]">{item.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
