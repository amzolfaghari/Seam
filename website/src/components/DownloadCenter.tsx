import { useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileCode2,
  HardDriveDownload,
  Info,
  Package,
  ShieldCheck,
  Smartphone,
  TerminalSquare,
} from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  RELEASES_PAGE,
  RELEASE_WORKFLOW_URL,
  type GithubData,
} from "@/hooks/useGithubData";
import { cn, formatBytes, formatReleaseDate } from "@/lib/utils";
import { CopyCommand } from "./CopyCommand";

interface DownloadCenterProps {
  github: GithubData;
}

export function DownloadCenter({ github }: DownloadCenterProps) {
  const { lang, t } = useLanguage();
  const [distroId, setDistroId] = useState<string>("arch");

  const formattedDate = formatReleaseDate(github.publishedAt, lang);
  const appimageAsset = github.assets.appimage;
  const debAsset = github.assets.deb;
  const rpmAsset = github.assets.rpm;
  const apkAsset = github.assets.apk;

  const appimageName = appimageAsset?.name ?? "Seam_*.AppImage";
  const appimageCommand = `chmod +x ${appimageName} && ./${appimageName}`;

  const activeDistro =
    t.downloads.hostTools.distros.find((d) => d.id === distroId) ??
    t.downloads.hostTools.distros[0]!;

  return (
    <section
      id="download"
      className="scroll-mt-20 border-t border-white/[0.08] bg-[#0B0D12]/60 py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Header row */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <span className="font-mono text-xs font-semibold tracking-wider text-[#818CF8] uppercase">
              {t.downloads.eyebrow}
            </span>
            <h2 className="mt-2.5 text-3xl font-semibold tracking-tight text-[#F8FAFC] sm:text-4xl">
              {t.downloads.title}
            </h2>
            <p className="mt-3 text-base text-[#A1A1AA]">{t.downloads.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#111115] px-3.5 py-1.5 text-xs">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              <span className="text-[#A1A1AA]">{t.downloads.releaseBadge}:</span>
              <span className="font-mono font-semibold text-[#F8FAFC] bidi-ltr">
                {github.tagName}
              </span>
              {formattedDate && (
                <span className="text-[#71717A]">
                  · {t.downloads.publishedPrefix} {formattedDate}
                </span>
              )}
            </div>

            <a
              href={RELEASES_PAGE}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#111115] px-3.5 py-1.5 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.18]"
            >
              <span>{t.downloads.allReleasesLink}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#71717A]" strokeWidth={1.75} />
            </a>
          </div>
        </div>

        {/* 2-Column Platform Cards */}
        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LINUX DESKTOP (7 cols) */}
          <div className="seam-card flex flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-7">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.1] bg-[#15161C] text-[#818CF8]">
                    <HardDriveDownload className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-[#F8FAFC]">
                      {t.downloads.linux.title}
                    </h3>
                    <p className="text-xs text-[#A1A1AA]">{t.downloads.linux.subtitle}</p>
                  </div>
                </div>
              </div>

              {/* Primary Recommended AppImage Box */}
              <div className="mt-6 rounded-xl border border-[#6366F1]/30 bg-[#0D0E14] p-4 sm:p-5">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-[#F8FAFC] bidi-ltr">
                        .AppImage
                      </span>
                      <span className="rounded-full border border-[#10B981]/35 bg-[#10B981]/15 px-2 py-0.5 text-[11px] font-medium text-[#34D399]">
                        {t.downloads.linux.recommended}
                      </span>
                      {appimageAsset && appimageAsset.size > 0 && (
                        <span className="font-mono text-xs text-[#71717A] bidi-ltr tabular">
                          {formatBytes(appimageAsset.size)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                      {t.downloads.linux.appimageDesc}
                    </p>
                  </div>

                  <a
                    href={appimageAsset?.url ?? github.releaseUrl}
                    target={appimageAsset ? undefined : "_blank"}
                    rel={appimageAsset ? undefined : "noopener noreferrer"}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#6366F1] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#6E73FF]"
                  >
                    <Download className="h-4 w-4" strokeWidth={1.75} />
                    <span>{t.downloads.linux.downloadBtn} .AppImage</span>
                  </a>
                </div>

                {/* Quick chmod +x command */}
                <div className="mt-4">
                  <CopyCommand
                    compact
                    label={t.downloads.linux.appimageQuickRunLabel}
                    command={appimageCommand}
                  />
                </div>

                <p className="mt-2.5 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[#71717A]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#818CF8]" strokeWidth={1.75} />
                  <span>{t.downloads.linux.gearLeverTip}</span>
                </p>
              </div>

              {/* Native distro packages: .deb and .rpm */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* .deb */}
                <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0B0D12] p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-[#F8FAFC] bidi-ltr">
                        <Package className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.75} />
                        .deb
                      </span>
                      {debAsset && debAsset.size > 0 && (
                        <span className="font-mono text-xs text-[#71717A] bidi-ltr tabular">
                          {formatBytes(debAsset.size)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                      {t.downloads.linux.debDesc}
                    </p>
                  </div>
                  <a
                    href={debAsset?.url ?? github.releaseUrl}
                    target={debAsset ? undefined : "_blank"}
                    rel={debAsset ? undefined : "noopener noreferrer"}
                    className="mt-3.5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#15161C] px-3 py-2 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.2] hover:bg-[#1A1B23]"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{t.downloads.linux.downloadBtn} .deb</span>
                  </a>
                </div>

                {/* .rpm */}
                <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0B0D12] p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-[#F8FAFC] bidi-ltr">
                        <Package className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.75} />
                        .rpm
                      </span>
                      {rpmAsset && rpmAsset.size > 0 && (
                        <span className="font-mono text-xs text-[#71717A] bidi-ltr tabular">
                          {formatBytes(rpmAsset.size)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                      {t.downloads.linux.rpmDesc}
                    </p>
                  </div>
                  <a
                    href={rpmAsset?.url ?? github.releaseUrl}
                    target={rpmAsset ? undefined : "_blank"}
                    rel={rpmAsset ? undefined : "noopener noreferrer"}
                    className="mt-3.5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#15161C] px-3 py-2 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.2] hover:bg-[#1A1B23]"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{t.downloads.linux.downloadBtn} .rpm</span>
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* ANDROID COMPANION (5 cols) */}
          <div className="seam-card flex flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-5">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 text-[#34D399]">
                  <Smartphone className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-[#F8FAFC]">
                    {t.downloads.android.title}
                  </h3>
                  <p className="text-xs text-[#A1A1AA]">{t.downloads.android.subtitle}</p>
                </div>
              </div>

              <div className="mt-6 rounded-xl border border-white/[0.08] bg-[#0B0D12] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-mono text-sm font-semibold text-[#F8FAFC] bidi-ltr">
                    <span>.apk</span>
                    <span className="rounded-full border border-white/[0.1] bg-[#15161C] px-2 py-0.5 font-sans text-[11px] font-medium text-[#D4D4D8]">
                      {t.downloads.android.badge}
                    </span>
                  </span>
                  {apkAsset && apkAsset.size > 0 && (
                    <span className="font-mono text-xs text-[#71717A] bidi-ltr tabular">
                      {formatBytes(apkAsset.size)}
                    </span>
                  )}
                </div>

                <p className="mt-2 text-xs leading-relaxed text-[#A1A1AA]">
                  {t.downloads.android.apkDesc}
                </p>

                <a
                  href={apkAsset?.url ?? github.releaseUrl}
                  target={apkAsset ? undefined : "_blank"}
                  rel={apkAsset ? undefined : "noopener noreferrer"}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-2.5 text-xs font-semibold text-[#052E1C] shadow-xs transition-colors hover:bg-[#34D399]"
                >
                  <Download className="h-4 w-4" strokeWidth={2} />
                  <span>{t.downloads.android.downloadApkBtn}</span>
                </a>

                <ul className="mt-4 space-y-1.5 border-t border-white/[0.06] pt-3.5">
                  {t.downloads.android.requirements.map((req) => (
                    <li key={req} className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 text-[#10B981]"
                        strokeWidth={1.75}
                      />
                      <span>{req}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Sideloading & Play Protect note */}
              <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#111218] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#E4E4E7]">
                  <ShieldCheck className="h-4 w-4 text-[#818CF8]" strokeWidth={1.75} />
                  <span>{t.downloads.android.sideloadTitle}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                  {t.downloads.android.sideloadNote}
                </p>
                <a
                  href={RELEASE_WORKFLOW_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-[#818CF8] hover:text-[#A5B4FC]"
                >
                  <FileCode2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{t.downloads.android.verifyLinkText}</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Optional Host Tools Strip (adb & scrcpy) */}
        <div className="seam-card mt-6 rounded-2xl p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                <TerminalSquare className="h-4 w-4 text-[#818CF8]" strokeWidth={1.75} />
                <h3>{t.downloads.hostTools.title}</h3>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                {t.downloads.hostTools.subtitle}
              </p>
            </div>

            <div className="flex flex-col gap-2.5 lg:min-w-[430px]">
              <div
                role="tablist"
                aria-label="Linux distribution commands"
                className="flex flex-wrap gap-1.5"
              >
                {t.downloads.hostTools.distros.map((distro) => {
                  const selected = distro.id === activeDistro.id;
                  return (
                    <button
                      key={distro.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setDistroId(distro.id)}
                      className={cn(
                        "rounded-lg border px-2.5 py-1 font-mono text-xs transition-colors cursor-pointer bidi-ltr",
                        selected
                          ? "border-[#6366F1]/50 bg-[#6366F1]/15 text-[#E0E7FF]"
                          : "border-white/[0.08] bg-[#0B0D12] text-[#A1A1AA] hover:text-[#F8FAFC]"
                      )}
                    >
                      {distro.label}
                    </button>
                  );
                })}
              </div>

              <CopyCommand compact command={activeDistro.command} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
