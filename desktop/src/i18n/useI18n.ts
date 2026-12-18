import { useCallback, useMemo } from "react";
import { en, type TranslationSchema } from "./en";
import { fa } from "./fa";
import {
  normalizeLanguage,
  readCachedLanguage,
  type AppLanguage,
} from "@/lib/theme";
import { errorMessage } from "@/lib/utils";
import { useApp } from "@/store/app";

export type { TranslationSchema };

export function getDictionary(lang: AppLanguage): TranslationSchema {
  return lang === "fa" ? fa : en;
}

export function interpolate(
  template: string,
  vars?: Record<string, string | number>,
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match,
  );
}

export function translateBackendError(raw: unknown, t: TranslationSchema): string {
  const msg = errorMessage(raw);
  const lower = msg.toLowerCase();
  if (lower.includes("no device connected")) return t.errors.noDevice;
  if (lower.includes("connection is closing")) return t.errors.closing;
  if (lower.includes("unsupported")) return t.errors.unsupported;
  return msg;
}

export function useI18n(): {
  lang: AppLanguage;
  isRtl: boolean;
  t: TranslationSchema;
  fmt: typeof interpolate;
  err: (e: unknown) => string;
} {
  const settingsLang = useApp((s) => s.settings?.language);
  const lang = normalizeLanguage(settingsLang ?? readCachedLanguage());
  const t = getDictionary(lang);
  const err = useCallback((e: unknown) => translateBackendError(e, t), [t]);

  return useMemo(
    () => ({
      lang,
      isRtl: lang === "fa",
      t,
      fmt: interpolate,
      err,
    }),
    [lang, t, err],
  );
}
