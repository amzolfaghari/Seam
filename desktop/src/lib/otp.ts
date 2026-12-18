/**
 * TypeScript mirror of the Smart Auto-OTP Extractor (`src-tauri/src/otp.rs`).
 * Supports English, Persian (۰-۹), and Arabic-Indic (٠-٩) numerals + keywords.
 */

const KEYWORDS = [
  "otp",
  "one-time",
  "one time",
  "passcode",
  "verification",
  "verify",
  "code",
  "pin",
  "رمز",
  "کد",
  "كد",
  "تایید",
  "تأیید",
  "تاييد",
  "پویا",
  "یکبار",
  "یک بار",
];

/** Convert Persian (`۰-۹`) and Arabic-Indic (`٠-٩`) digits to ASCII `0-9`. */
export function normalizeDigits(input: string): string {
  return input.replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => {
    const cp = ch.charCodeAt(0);
    const digit = cp >= 0x06f0 ? cp - 0x06f0 : cp - 0x0660;
    return String.fromCharCode(48 + digit);
  });
}

export function extractOtp(text: string): string | null {
  const normalized = normalizeDigits(text);
  const lower = normalized.toLowerCase();

  const keywordEnds: number[] = [];
  for (const kw of KEYWORDS) {
    let idx = 0;
    const isAscii = /^[\x00-\x7F]+$/.test(kw);
    while ((idx = lower.indexOf(kw, idx)) !== -1) {
      const end = idx + kw.length;
      if (isAscii) {
        const before = idx === 0 ? "" : lower[idx - 1] ?? "";
        const after = end >= lower.length ? "" : lower[end] ?? "";
        if (/[a-z]/.test(before) || /[a-z]/.test(after)) {
          idx = end;
          continue;
        }
      }
      keywordEnds.push(end);
      idx = end;
    }
  }
  if (keywordEnds.length === 0) return null;

  const runs: Array<{ index: number; code: string }> = [];
  for (const m of lower.matchAll(/\d+/g)) {
    const code = m[0];
    const start = m.index ?? 0;
    if (code.length < 4 || code.length > 8) continue;
    const before = start > 0 ? lower[start - 1] : "";
    const before2 = start > 1 ? lower[start - 2] : "";
    const after = lower[start + code.length] ?? "";
    const after2 = lower[start + code.length + 1] ?? "";
    const isSep = (c: string) => c === "," || c === "." || c === "/";
    if (isSep(before ?? "") && /\d/.test(before2 ?? "")) continue;
    if (isSep(after) && /\d/.test(after2)) continue;
    runs.push({ index: start, code });
  }
  if (runs.length === 0) return null;

  let best: { gap: number; code: string } | null = null;
  for (const kwEnd of keywordEnds) {
    const next = runs.find((r) => r.index >= kwEnd);
    if (next) {
      const gap = next.index - kwEnd;
      if (gap <= 48 && (!best || gap < best.gap)) {
        best = { gap, code: next.code };
      }
    }
  }
  return best ? best.code : (runs[0]?.code ?? null);
}
