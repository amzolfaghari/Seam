import {
  ISSUES_URL,
  LATEST_RELEASE_PAGE,
  LICENSE_URL,
  PROTOCOL_DOC_URL,
  README_EN_URL,
  README_FA_URL,
  REPO_URL,
} from "@/hooks/useGithubData";
import { useLanguage } from "@/i18n/LanguageContext";
import { SeamLogo } from "./SeamLogo";

export function Footer() {
  const { t } = useLanguage();

  const footerLinks = [
    { href: REPO_URL, label: t.footer.links.repo },
    { href: LATEST_RELEASE_PAGE, label: t.footer.links.releases },
    { href: PROTOCOL_DOC_URL, label: t.footer.links.protocol },
    { href: ISSUES_URL, label: t.footer.links.issues },
    { href: README_EN_URL, label: t.footer.links.readmeEn },
    { href: README_FA_URL, label: t.footer.links.readmeFa },
  ];

  return (
    <footer className="border-t border-white/[0.08] bg-[#09090B] py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-center">
          <div>
            <div className="flex items-center gap-2.5">
              <SeamLogo size={26} />
              <span className="text-base font-semibold tracking-tight text-[#F8FAFC]">Seam</span>
            </div>
            <p className="mt-2.5 max-w-md text-xs leading-relaxed text-[#A1A1AA]">
              {t.footer.tagline}
            </p>
          </div>

          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
            {footerLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#F8FAFC]"
              >
                {link.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="mt-8 flex flex-col justify-between gap-2 border-t border-white/[0.06] pt-6 text-xs text-[#71717A] sm:flex-row sm:items-center">
          <a
            href="https://github.com/amzolfaghari"
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-[#A1A1AA]"
          >
            {t.footer.builtBy}
          </a>
          <a
            href={LICENSE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-[#A1A1AA]"
          >
            {t.footer.license}
          </a>
        </div>
      </div>
    </footer>
  );
}
