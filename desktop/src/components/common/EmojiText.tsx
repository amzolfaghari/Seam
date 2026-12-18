import { memo, useMemo, useState } from "react";

const APPLE_EMOJI_CDN =
  "https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64";

/**
 * Matches:
 * 1. Regional indicator flag pairs (🇺🇸, 🇮🇷, …)
 * 2. Keycap emoji sequences (0️⃣–9️⃣, #️⃣, *️⃣)
 * 3. Emoji presentation & Extended_Pictographic sequences including skin-tone
 *    modifiers, variation selectors (FE0F), tag sequences, and compound ZWJ chains.
 */
const EMOJI_REGEX =
  /(\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F|\p{Extended_Pictographic})(?:\p{Emoji_Modifier}|\uFE0F|[\u{E0020}-\u{E007E}]+\u{E007F})?(?:\u200D(?:\p{Emoji_Presentation}|\p{Extended_Pictographic})(?:\p{Emoji_Modifier}|\uFE0F)?)*)/gu;

// Plain symbols like ©, ®, ™ should remain text unless explicitly followed by FE0F.
const TEXT_SYMBOL_ONLY = /^[\u00A9\u00AE\u2122]$/;

const resolvedUrlCache = new Map<string, string>();
const failedEmojiSet = new Set<string>();

function emojiCandidateUrls(emoji: string): [string, string | null] {
  const codepoints: string[] = [];
  for (const ch of Array.from(emoji)) {
    const cp = ch.codePointAt(0);
    if (cp === undefined || cp === 0xfe0e) continue;
    codepoints.push(cp.toString(16).toLowerCase().padStart(4, "0"));
  }
  const primarySlug = codepoints.join("-");
  const primaryUrl = `${APPLE_EMOJI_CDN}/${primarySlug}.png`;

  // In emoji-datasource-apple, some BMP glyphs live under `<hex>-fe0f.png`
  // even when sent without U+FE0F (e.g. ❤ -> 2764-fe0f.png), and vice-versa.
  let altUrl: string | null = null;
  if (codepoints.length === 1 && !primarySlug.endsWith("-fe0f")) {
    altUrl = `${APPLE_EMOJI_CDN}/${primarySlug}-fe0f.png`;
  } else if (primarySlug.endsWith("-fe0f")) {
    altUrl = `${APPLE_EMOJI_CDN}/${primarySlug.slice(0, -5)}.png`;
  }
  return [primaryUrl, altUrl];
}

const AppleEmoji = memo(function AppleEmoji({ emoji }: { emoji: string }) {
  const [primaryUrl, altUrl] = useMemo(() => emojiCandidateUrls(emoji), [emoji]);
  const [src, setSrc] = useState<string | null>(() => {
    if (failedEmojiSet.has(emoji)) return null;
    return resolvedUrlCache.get(emoji) ?? primaryUrl;
  });

  if (!src) {
    return <>{emoji}</>;
  }

  return (
    <img
      src={src}
      alt={emoji}
      draggable={false}
      decoding="async"
      onLoad={() => {
        resolvedUrlCache.set(emoji, src);
      }}
      onError={() => {
        if (src === primaryUrl && altUrl) {
          setSrc(altUrl);
        } else {
          failedEmojiSet.add(emoji);
          setSrc(null);
        }
      }}
      style={{
        width: "1.2em",
        height: "1.2em",
        verticalAlign: "-0.2em",
      }}
      className="mx-[0.04em] inline-block shrink-0 object-contain select-text"
    />
  );
});

interface EmojiTextProps {
  text: string;
}

/**
 * Renders mixed Persian/Arabic/English strings with inline iOS / Apple-style
 * emoji images and graceful offline fallback to native characters.
 */
export const EmojiText = memo(function EmojiText({ text }: EmojiTextProps) {
  const segments = useMemo(() => {
    if (!text) return [];
    const parts: Array<{ emoji: boolean; value: string }> = [];
    let lastIndex = 0;

    for (const match of text.matchAll(EMOJI_REGEX)) {
      const value = match[0];
      const idx = match.index ?? 0;

      if (TEXT_SYMBOL_ONLY.test(value)) {
        continue;
      }
      if (idx > lastIndex) {
        parts.push({ emoji: false, value: text.slice(lastIndex, idx) });
      }
      parts.push({ emoji: true, value });
      lastIndex = idx + value.length;
    }

    if (lastIndex < text.length) {
      parts.push({ emoji: false, value: text.slice(lastIndex) });
    }
    return parts;
  }, [text]);

  if (!text) return null;
  if (segments.length === 1 && !segments[0]?.emoji) {
    return <>{text}</>;
  }

  return (
    <>
      {segments.map((seg, i) =>
        seg.emoji ? <AppleEmoji key={`${i}-${seg.value}`} emoji={seg.value} /> : seg.value,
      )}
    </>
  );
});
