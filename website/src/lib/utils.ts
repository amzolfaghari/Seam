import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Resolves a public asset path cleanly under Vite's `base` (`/Seam/` in production).
 */
export function assetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, "");
  return `${import.meta.env.BASE_URL}${clean}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  const decimals = idx >= 2 ? 1 : 0;
  return `${val.toFixed(decimals)} ${units[idx]}`;
}

export function formatReleaseDate(iso: string | null, lang: "en" | "fa"): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(lang === "fa" ? "fa-IR" : "en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(d);
  } catch {
    return iso.slice(0, 10);
  }
}
