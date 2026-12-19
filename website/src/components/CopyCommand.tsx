import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import { cn } from "@/lib/utils";

interface CopyCommandProps {
  command: string;
  label?: string;
  compact?: boolean;
  className?: string;
}

export function CopyCommand({ command, label, compact = false, className }: CopyCommandProps) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement("textarea");
      textarea.value = command;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <div className={cn("w-full", className)}>
      {label && (
        <div className="mb-1.5 flex items-center justify-between text-xs text-[#A1A1AA]">
          <span>{label}</span>
        </div>
      )}
      <div
        dir="ltr"
        className={cn(
          "bidi-ltr group flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0B0D12] text-left transition-colors hover:border-white/[0.16]",
          compact ? "px-3 py-2" : "px-3.5 py-2.5"
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5 overflow-x-auto">
          <Terminal
            className="h-3.5 w-3.5 shrink-0 text-[#71717A]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <code className="font-mono text-xs sm:text-[13px] text-[#E4E4E7] whitespace-nowrap">
            {command}
          </code>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`${t.meta.copy}: ${command}`}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer",
            copied
              ? "border-[#10B981]/40 bg-[#10B981]/15 text-[#34D399]"
              : "border-white/[0.08] bg-[#15161C] text-[#A1A1AA] hover:border-white/[0.18] hover:text-[#F8FAFC]"
          )}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" strokeWidth={2} />
              <span>{t.meta.copied}</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{t.meta.copy}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
