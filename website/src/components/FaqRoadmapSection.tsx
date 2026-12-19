import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ChevronDown, CircleDot } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import { cn } from "@/lib/utils";
import { CopyCommand } from "./CopyCommand";

export function FaqRoadmapSection() {
  const { t } = useLanguage();
  const [openId, setOpenId] = useState<string | null>("firewall");

  return (
    <section id="faq" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* FAQ Heading */}
        <div className="max-w-2xl">
          <span className="font-mono text-xs font-semibold tracking-wider text-[#818CF8] uppercase">
            {t.faq.eyebrow}
          </span>
          <h2 className="mt-2.5 text-3xl font-semibold tracking-tight text-[#F8FAFC] sm:text-4xl">
            {t.faq.title}
          </h2>
          <p className="mt-3 text-base text-[#A1A1AA]">{t.faq.subtitle}</p>
        </div>

        {/* FAQ Accordion */}
        <div className="mt-10 space-y-3">
          {t.faq.items.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div
                key={item.id}
                className="seam-card overflow-hidden rounded-2xl"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 text-start cursor-pointer"
                >
                  <span className="text-sm sm:text-[15px] font-semibold text-[#F8FAFC]">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-[#A1A1AA] transition-transform duration-200",
                      isOpen && "rotate-180 text-[#F8FAFC]"
                    )}
                    strokeWidth={1.75}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: "easeOut" }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-white/[0.06] px-5 pt-4 pb-5 sm:px-6">
                        <p className="text-sm leading-relaxed text-[#A1A1AA]">{item.answer}</p>
                        {item.commands && item.commands.length > 0 && (
                          <div className="mt-4 space-y-3">
                            {item.commands.map((cmd) => (
                              <CopyCommand
                                key={cmd.code}
                                compact
                                label={cmd.label}
                                command={cmd.code}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>

        {/* Roadmap Card */}
        <div className="mt-16">
          <div className="max-w-2xl">
            <span className="font-mono text-xs font-semibold tracking-wider text-[#818CF8] uppercase">
              {t.faq.roadmap.eyebrow}
            </span>
            <h3 className="mt-2 text-2xl font-semibold tracking-tight text-[#F8FAFC] sm:text-3xl">
              {t.faq.roadmap.title}
            </h3>
            <p className="mt-2 text-sm text-[#A1A1AA]">{t.faq.roadmap.subtitle}</p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Shipped */}
            <div className="seam-card rounded-2xl p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                <CheckCircle2 className="h-4 w-4 text-[#10B981]" strokeWidth={1.75} />
                <h4>{t.faq.roadmap.shippedTitle}</h4>
              </div>
              <ul className="mt-4 space-y-2.5">
                {t.faq.roadmap.shipped.map((line) => (
                  <li
                    key={line}
                    className="flex items-start gap-2.5 text-xs sm:text-[13.5px] leading-relaxed text-[#D4D4D8]"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Upcoming */}
            <div className="seam-card rounded-2xl p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                <CircleDot className="h-4 w-4 text-[#818CF8]" strokeWidth={1.75} />
                <h4>{t.faq.roadmap.upcomingTitle}</h4>
              </div>
              <ul className="mt-4 space-y-2.5">
                {t.faq.roadmap.upcoming.map((line) => (
                  <li
                    key={line}
                    className="flex items-start gap-2.5 text-xs sm:text-[13.5px] leading-relaxed text-[#A1A1AA]"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#6366F1]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
