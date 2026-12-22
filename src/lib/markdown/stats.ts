import { locale, plural, t } from "@/i18n";

export type TextStats = { words: number; characters: number; charactersNoSpaces: number; lines: number; readingMinutes: number };

const WORDS_PER_MINUTE = 230;

/** Removes Markdown syntax so that counts reflect what a reader sees. */
function toPlainText(source: string): string {
  return source
    .replace(/^(```|~~~).*$/gm, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/^\[[^\]]+\]:\s+\S+.*$/gm, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/^\s{0,3}(?:#{1,6}|>+|[-*+]|\d+[.)])\s+/gm, "")
    .replace(/^\s*\[[ xX]\]\s+/gm, "")
    .replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, "")
    .replace(/[*_~`|]/g, " ");
}

/** Use a numeric count for plural selection and the selected locale's digits for display. */
export function formatCount(count: number, one: string, other: string, vars?: Record<string, string | number>): string {
  return plural(count, one, other, vars).replace(String(count), () => count.toLocaleString(locale()));
}

let segmenter: Intl.Segmenter | null | undefined;
let segmentLanguage = "";

function countWords(text: string, language: string): number {
  if (segmenter === undefined || segmentLanguage !== language) {
    segmentLanguage = language;
    segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(language, { granularity: "word" }) : null;
  }
  // Intl.Segmenter also counts languages written without spaces; it is skipped for very long
  // texts, where the simple split is much faster.
  if (segmenter && text.length < 200_000) {
    let words = 0;
    for (const part of segmenter.segment(text)) if (part.isWordLike) words++;
    return words;
  }
  return text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

export function computeStats(source: string, language = locale()): TextStats {
  const plain = toPlainText(source);
  const words = countWords(plain, language);
  return {
    words,
    // Counted by character, not by UTF-16 unit: an emoji is one, not two.
    characters: Array.from(source).length,
    charactersNoSpaces: Array.from(source.replace(/\s/g, "")).length,
    lines: source.length === 0 ? 0 : source.split("\n").length,
    readingMinutes: words === 0 ? 0 : Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
  };
}

export function formatReadingTime(minutes: number): string {
  const lang = locale();
  if (minutes < 60) return t("{minutes} min read", { minutes: minutes.toLocaleString(lang) });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const params = { hours: hours.toLocaleString(lang), minutes: rest.toLocaleString(lang) };
  // The English abbreviation is invariant, but some locales spell out the hour unit.
  const template = rest ? "{hours} h {minutes} min read" : "{hours} h read";
  return plural(hours, template, template, params);
}
