//! Smart Auto-OTP extractor supporting English and Persian/Arabic text & numerals.

use regex::Regex;
use std::sync::OnceLock;

const MIN_LEN: usize = 4;
const MAX_LEN: usize = 8;
/// How far (in chars) after a keyword we look for the code first.
const KEYWORD_WINDOW: usize = 48;

const KEYWORDS: &[&str] = &[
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

/// Convert Persian (U+06F0–U+06F9) and Arabic-Indic (U+0660–U+0669) digits to ASCII.
pub fn normalize_digits(input: &str) -> String {
    input
        .chars()
        .map(|c| match c {
            '\u{06F0}'..='\u{06F9}' => char::from(b'0' + (c as u32 - 0x06F0) as u8),
            '\u{0660}'..='\u{0669}' => char::from(b'0' + (c as u32 - 0x0660) as u8),
            _ => c,
        })
        .collect()
}

fn digit_run_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"[0-9]+").expect("valid regex"))
}

/// A run of digits that is "standalone": exactly 4–8 digits and not glued to
/// grouping separators of a larger number (e.g. `1,250,000` or `12.50`).
fn standalone_runs(text: &str) -> Vec<(usize, &str)> {
    let bytes = text.as_bytes();
    digit_run_regex()
        .find_iter(text)
        .filter(|m| {
            let len = m.as_str().len();
            if !(MIN_LEN..=MAX_LEN).contains(&len) {
                return false;
            }
            let before = m.start().checked_sub(1).map(|i| bytes[i]);
            let after = bytes.get(m.end()).copied();
            let after2 = bytes.get(m.end() + 1).copied();
            let sep = |b: Option<u8>| matches!(b, Some(b',') | Some(b'.') | Some(b'/'));
            let digit = |b: Option<u8>| b.is_some_and(|b| b.is_ascii_digit());
            // `x,123` / `x.123` → part of a grouped / decimal number.
            let glued_before = sep(before)
                && m.start() >= 2
                && bytes[m.start() - 2].is_ascii_digit();
            let glued_after = sep(after) && digit(after2);
            !glued_before && !glued_after
        })
        .map(|m| (m.start(), m.as_str()))
        .collect()
}

/// Extract an OTP code from notification text. Returns ASCII digits.
pub fn extract_otp(text: &str) -> Option<String> {
    let normalized = normalize_digits(text);
    let lower = normalized.to_lowercase();

    // Keyword positions (byte offsets into `lower`). Lowercasing ASCII/Persian
    // does not change byte lengths for the characters we care about, but to be
    // safe we search in `lower` and map runs in `lower` as well.
    let mut keyword_ends: Vec<usize> = KEYWORDS
        .iter()
        .flat_map(|k| {
            let lower = &lower;
            lower.match_indices(k).filter_map(move |(i, m)| {
                let end = i + m.len();
                // ASCII keywords must be whole words ("pin" ≠ "shopping").
                if k.is_ascii() {
                    let b = lower.as_bytes();
                    let left_ok = i == 0 || !b[i - 1].is_ascii_alphabetic();
                    let right_ok = end >= b.len() || !b[end].is_ascii_alphabetic();
                    if !(left_ok && right_ok) {
                        return None;
                    }
                }
                Some(end)
            })
        })
        .collect();
    if keyword_ends.is_empty() {
        return None;
    }
    keyword_ends.sort_unstable();

    let runs = standalone_runs(&lower);
    if runs.is_empty() {
        return None;
    }

    // 1) Prefer the first run that follows a keyword within the window.
    let mut best: Option<(usize, &str)> = None;
    for &kw_end in &keyword_ends {
        if let Some(&(pos, run)) = runs.iter().find(|(pos, _)| *pos >= kw_end) {
            let gap = lower[kw_end..pos].chars().count();
            if gap <= KEYWORD_WINDOW && best.is_none_or(|(g, _)| gap < g) {
                best = Some((gap, run));
            }
        }
    }
    if let Some((_, run)) = best {
        return Some(run.to_string());
    }

    // 2) Fallback: code precedes the keyword (e.g. "482919 is your code").
    runs.first().map(|(_, r)| r.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn persian_bank_sms() {
        let sms = "بانک ملت\nرمز پویا: ۴۸۲۹۱۹\nمبلغ: ۱,۲۵۰,۰۰۰ ریال\nکارت ۶۱۰۴****۱۲۳۴";
        assert_eq!(extract_otp(sms).as_deref(), Some("482919"));
    }

    #[test]
    fn persian_code_glued() {
        assert_eq!(extract_otp("کد تایید شما:۵۵۱۲۳").as_deref(), Some("55123"));
    }

    #[test]
    fn arabic_indic_digits() {
        assert_eq!(extract_otp("رمز التحقق ٧٣٩٢").as_deref(), Some("7392"));
    }

    #[test]
    fn english_variants() {
        assert_eq!(extract_otp("Your verification code is 739201.").as_deref(), Some("739201"));
        assert_eq!(extract_otp("G-482913 is your Google verification code.").as_deref(), Some("482913"));
        assert_eq!(extract_otp("Use OTP 1234 to login").as_deref(), Some("1234"));
    }

    #[test]
    fn ignores_without_keyword() {
        assert_eq!(extract_otp("Meet me at room 4821 tomorrow"), None);
    }

    #[test]
    fn ignores_amounts() {
        assert_eq!(extract_otp("Your code expires. Amount 1,250,000"), None);
    }

    #[test]
    fn normalize() {
        assert_eq!(normalize_digits("۰۱۲۳۴۵۶۷۸۹ ٠١٢٣٤٥٦٧٨٩"), "0123456789 0123456789");
    }
}
