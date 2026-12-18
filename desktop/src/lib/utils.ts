import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { AppLanguage } from "./theme";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function errorMessage(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return "Unknown error";
}

const rtfEn = new Intl.RelativeTimeFormat("en", { numeric: "auto", style: "short" });
const rtfFa = new Intl.RelativeTimeFormat("fa-IR", { numeric: "auto", style: "short" });

export function timeAgo(
  ts: number,
  now: number = Date.now(),
  lang: AppLanguage = "en",
): string {
  const diff = Math.round((ts - now) / 1000);
  const abs = Math.abs(diff);
  if (abs < 10) return lang === "fa" ? "هم‌اکنون" : "just now";
  const formatter = lang === "fa" ? rtfFa : rtfEn;
  if (abs < 60) return formatter.format(diff, "second");
  if (abs < 3600) return formatter.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return formatter.format(Math.round(diff / 3600), "hour");
  return formatter.format(Math.round(diff / 86400), "day");
}

export function clockTime(ts: number, lang: AppLanguage = "en"): string {
  return new Date(ts).toLocaleTimeString(lang === "fa" ? "fa-IR" : undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatBytes(bytes: number, lang: AppLanguage = "en"): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return lang === "fa" ? "0 بایت" : "0 B";
  const units = lang === "fa" ? ["بایت", "کیلوبایت", "مگابایت", "گیگابایت"] : ["B", "KB", "MB", "GB"];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  if (idx === 0) return `${Math.round(val)} ${units[0]}`;
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

/** Deterministic hue for an app name -> used for monogram badges. */
export function hueFor(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
  return h;
}

export function formatCallDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
