import { useEffect, useState } from "react";

export type ThemeMode = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";
export type AppLanguage = "en" | "fa";

export const THEME_STORAGE_KEY = "seam-theme";
export const LANG_STORAGE_KEY = "seam-lang";
export const UI_PREFS_EVENT = "seam:ui-prefs";

export function normalizeTheme(value: unknown): ThemeMode {
  if (value === "light" || value === "system" || value === "dark") return value;
  return "dark";
}

export function normalizeLanguage(value: unknown): AppLanguage {
  return value === "fa" ? "fa" : "en";
}

export function readCachedTheme(): ThemeMode {
  try {
    return normalizeTheme(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "dark";
  }
}

export function readCachedLanguage(): AppLanguage {
  try {
    return normalizeLanguage(localStorage.getItem(LANG_STORAGE_KEY));
  } catch {
    return "en";
  }
}

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode === "light") return "light";
  if (mode === "dark") return "dark";
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "dark";
}

export function applyPreferencesToDom(theme: ThemeMode, language: AppLanguage): ResolvedTheme {
  const safeTheme = normalizeTheme(theme);
  const safeLang = normalizeLanguage(language);
  const resolved = resolveTheme(safeTheme);

  try {
    localStorage.setItem(THEME_STORAGE_KEY, safeTheme);
    localStorage.setItem(LANG_STORAGE_KEY, safeLang);
  } catch {
    // Ignore storage quota/access errors
  }

  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.classList.toggle("dark", resolved === "dark");
    root.style.colorScheme = resolved;
    root.lang = safeLang;
    root.dir = safeLang === "fa" ? "rtl" : "ltr";
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(UI_PREFS_EVENT, {
        detail: { theme: safeTheme, language: safeLang, resolved },
      }),
    );
  }

  return resolved;
}

/**
 * Keeps DOM theme + RTL direction synchronized with settings, OS `prefers-color-scheme`,
 * and cross-window `localStorage` changes (for `main` and `toast-overlay`).
 */
export function useSystemThemeSync(
  themeMode: ThemeMode,
  language: AppLanguage,
): ResolvedTheme {
  const [resolved, setResolved] = useState<ResolvedTheme>(() =>
    applyPreferencesToDom(themeMode, language),
  );

  useEffect(() => {
    setResolved(applyPreferencesToDom(themeMode, language));
  }, [themeMode, language]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      if (themeMode === "system") {
        setResolved(applyPreferencesToDom("system", language));
      }
    };
    mq.addEventListener("change", onSystemChange);
    return () => mq.removeEventListener("change", onSystemChange);
  }, [themeMode, language]);

  return resolved;
}
