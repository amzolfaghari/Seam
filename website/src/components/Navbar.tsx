import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Languages, Menu, Star, X } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import { REPO_URL } from "@/hooks/useGithubData";
import { SeamLogo } from "./SeamLogo";
import { cn } from "@/lib/utils";

interface NavbarProps {
  stars: number | null;
}

export function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={cn("h-4 w-4", className)}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
      />
    </svg>
  );
}

export function Navbar({ stars }: NavbarProps) {
  const { lang, setLang, t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { href: "#features", label: t.nav.features },
    { href: "#download", label: t.nav.download },
    { href: "#trust", label: t.nav.trust },
    { href: "#quickstart", label: t.nav.quickstart },
    { href: "#faq", label: t.nav.faq },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#09090B]/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        {/* Brand */}
        <a
          href="#"
          className="group inline-flex items-center gap-2.5 text-[#F8FAFC] focus:outline-none"
        >
          <SeamLogo size={30} className="transition-transform duration-200 group-hover:scale-105" />
          <span className="text-[17px] font-semibold tracking-tight">Seam</span>
        </a>

        {/* Desktop links */}
        <nav aria-label="Main" className="hidden md:flex items-center gap-1">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-1.5 text-[13.5px] font-medium text-[#A1A1AA] transition-colors hover:bg-white/[0.04] hover:text-[#F8FAFC]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {/* Segmented EN / فارسی toggle */}
          <div
            role="group"
            aria-label="Language switcher"
            className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#111115] p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => setLang("en")}
              className={cn(
                "rounded-md px-2 py-1 font-medium transition-colors cursor-pointer",
                lang === "en"
                  ? "bg-[#1A1B23] text-[#F8FAFC] shadow-xs"
                  : "text-[#71717A] hover:text-[#A1A1AA]"
              )}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang("fa")}
              className={cn(
                "rounded-md px-2 py-1 font-medium transition-colors cursor-pointer",
                lang === "fa"
                  ? "bg-[#1A1B23] text-[#F8FAFC] shadow-xs"
                  : "text-[#71717A] hover:text-[#A1A1AA]"
              )}
            >
              فارسی
            </button>
          </div>

          {/* GitHub link with live stars */}
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#111115] px-2.5 py-1.5 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.18] hover:bg-[#15161C]"
          >
            <GitHubIcon className="h-3.5 w-3.5 text-[#F8FAFC]" />
            <span>{t.nav.githubLabel}</span>
            {typeof stars === "number" && (
              <span className="inline-flex items-center gap-0.5 rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-[#A1A1AA] tabular">
                <Star className="h-2.5 w-2.5 fill-amber-400/80 text-amber-400" strokeWidth={1.75} />
                {stars}
              </span>
            )}
          </a>

          {/* Primary Download CTA */}
          <a
            href="#download"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#6E73FF]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{t.nav.downloadCta}</span>
          </a>

          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? t.nav.menuClose : t.nav.menuOpen}
            className="inline-flex md:hidden items-center justify-center rounded-lg border border-white/[0.08] bg-[#111115] p-2 text-[#E4E4E7] hover:border-white/[0.16]"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <Menu className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="overflow-hidden border-t border-white/[0.08] bg-[#0B0D12] md:hidden"
          >
            <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-3">
              {navItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-[#E4E4E7] hover:bg-white/[0.05]"
                >
                  {item.label}
                </a>
              ))}
              <div className="mt-2 flex items-center gap-2 border-t border-white/[0.06] pt-3">
                <a
                  href="#download"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#6366F1] px-3.5 py-2 text-xs font-medium text-white"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{t.nav.downloadCta}</span>
                </a>
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#111115] px-3.5 py-2 text-xs font-medium text-[#E4E4E7]"
                >
                  <GitHubIcon className="h-3.5 w-3.5" />
                  <span>{t.nav.githubLabel}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLang(lang === "en" ? "fa" : "en")}
                  className="inline-flex items-center justify-center rounded-lg border border-white/[0.08] bg-[#111115] p-2 text-[#A1A1AA]"
                  aria-label="Toggle language"
                >
                  <Languages className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
