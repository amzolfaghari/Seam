import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Cable,
  Download,
  Monitor,
  Smartphone,
  Sparkles,
  Sun,
} from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import { REPO_URL } from "@/hooks/useGithubData";
import { assetUrl, cn } from "@/lib/utils";
import { SeamLogo } from "./SeamLogo";
import { GitHubIcon } from "./Navbar";

interface HeroSectionProps {
  tagName: string;
  releaseUrl: string;
}

type PreviewTab = "banner" | "dark" | "light" | "android";

export function HeroSection({ tagName, releaseUrl }: HeroSectionProps) {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<PreviewTab>("banner");

  const tabs: Array<{
    id: PreviewTab;
    label: string;
    src: string;
    alt: string;
    icon: typeof Monitor;
  }> = [
    {
      id: "banner",
      label: t.hero.tabs.banner,
      src: assetUrl("screenshots/hero-banner.jpg"),
      alt: "Seam — Local-first desktop-to-Android companion overview",
      icon: Sparkles,
    },
    {
      id: "dark",
      label: t.hero.tabs.dark,
      src: assetUrl("screenshots/desktop-dark.png"),
      alt: "Seam Linux Desktop App in Obsidian Dark Theme",
      icon: Monitor,
    },
    {
      id: "light",
      label: t.hero.tabs.light,
      src: assetUrl("screenshots/desktop-light.png"),
      alt: "Seam Linux Desktop App in Daylight Light Theme",
      icon: Sun,
    },
    {
      id: "android",
      label: t.hero.tabs.android,
      src: assetUrl("screenshots/android.png"),
      alt: "Seam Native Android Companion App",
      icon: Smartphone,
    },
  ];

  const currentTab = tabs.find((item) => item.id === activeTab) ?? tabs[0]!;

  return (
    <section className="relative overflow-hidden pt-12 pb-16 sm:pt-20 sm:pb-24">
      {/* Subtle architectural micro-dot grid + restrained radial top glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-micro-dots mask-radial-fade"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[-180px] left-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full opacity-90 blur-3xl"
        style={{
          background:
            "radial-gradient(closest-side, rgba(99, 102, 241, 0.16), rgba(16, 185, 129, 0.04), transparent)",
        }}
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        {/* Centered Hero Copy */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-3xl text-center"
        >
          {/* Live Release Pill */}
          <a
            href={releaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#111115]/90 px-3.5 py-1.5 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-[#6366F1]/50 hover:bg-[#15161C]"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
            </span>
            <span className="font-mono text-[11.5px] font-semibold text-[#F8FAFC] bidi-ltr">
              {tagName}
            </span>
            <span className="text-[#A1A1AA]">{t.hero.badgeSuffix}</span>
            <ArrowUpRight
              className="h-3.5 w-3.5 text-[#71717A] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#F8FAFC]"
              strokeWidth={1.75}
            />
          </a>

          {/* Display Headline */}
          <h1 className="mt-6 text-4xl font-semibold tracking-tight text-[#F8FAFC] sm:text-5xl lg:text-[56px] lg:leading-[1.1]">
            {t.hero.titleStart}{" "}
            <span className="bg-gradient-to-r from-[#818CF8] via-[#A5B4FC] to-[#6366F1] bg-clip-text text-transparent">
              {t.hero.titleAccent}
            </span>{" "}
            {t.hero.titleEnd}
          </h1>

          {/* Subheadline */}
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#A1A1AA] sm:text-[17px]">
            {t.hero.subtitle}
          </p>

          {/* CTAs */}
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href="#download"
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#6366F1] px-6 py-3 text-sm font-medium text-white shadow-[0_1px_0_rgba(255,255,255,0.18)_inset,0_10px_30px_-10px_rgba(99,102,241,0.55)] transition-all hover:bg-[#6E73FF]"
            >
              <Download className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.hero.primaryCta}</span>
              <span className="rounded-md bg-black/25 px-1.5 py-0.5 font-mono text-[11px] text-white/90 bidi-ltr">
                {tagName}
              </span>
            </a>

            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-[#111115] px-6 py-3 text-sm font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.2] hover:bg-[#15161C]"
            >
              <GitHubIcon className="h-4 w-4" />
              <span>{t.hero.secondaryCta}</span>
            </a>
          </div>

          <p className="mt-3.5 font-mono text-xs text-[#71717A] bidi-ltr">{t.hero.archNote}</p>
        </motion.div>

        {/* Flagship Visual Centerpiece */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="mt-12 sm:mt-14"
        >
          <div className="relative rounded-2xl border border-white/[0.1] bg-[#0E0F14] p-1.5 sm:p-2 shadow-[0_24px_80px_-20px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.03)]">
            {/* Custom Seam-style Window Titlebar Chrome */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-white/[0.07] bg-[#09090B] px-3.5 py-2.5">
              {/* Left: Logo + session status */}
              <div className="flex items-center gap-2.5">
                <SeamLogo size={20} />
                <span className="hidden sm:inline font-mono text-xs text-[#A1A1AA] bidi-ltr">
                  {t.hero.windowLabel}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#34D399]">
                  <Cable className="h-3 w-3" strokeWidth={1.75} />
                  <span>{t.hero.statusTransport}</span>
                  <span className="text-[#10B981]/50">·</span>
                  <span className="font-mono bidi-ltr">{t.hero.statusPill}</span>
                </span>
              </div>

              {/* Right: Interactive View Switcher */}
              <div
                role="tablist"
                aria-label="Product showcase views"
                className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.07] bg-[#111115] p-0.5"
              >
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const selected = tab.id === activeTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(tab.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                        selected
                          ? "bg-[#1A1B23] text-[#F8FAFC] shadow-xs"
                          : "text-[#71717A] hover:text-[#E4E4E7]"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Viewport Stage */}
            <div className="relative overflow-hidden rounded-b-xl bg-[#09090B]">
              <AnimatePresence mode="wait">
                {currentTab.id === "android" ? (
                  <motion.div
                    key="android"
                    initial={{ opacity: 0, scale: 0.99 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.99 }}
                    transition={{ duration: 0.2 }}
                    className="flex flex-col items-center justify-center bg-micro-dots py-8 px-4 sm:py-10"
                  >
                    <div className="overflow-hidden rounded-[28px] border border-white/[0.14] bg-[#09090B] shadow-2xl">
                      <img
                        src={currentTab.src}
                        alt={currentTab.alt}
                        className="max-h-[560px] w-auto object-contain"
                      />
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key={currentTab.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <img
                      src={currentTab.src}
                      alt={currentTab.alt}
                      className="block w-full h-auto object-cover"
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
