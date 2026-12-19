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

let segmenter: Intl.Segmenter | null | undefined;

function countWords(text: string): number {
  if (segmenter === undefined) {
    segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "word" }) : null;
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

export function computeStats(source: string): TextStats {
  const plain = toPlainText(source);
  const words = countWords(plain);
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
  if (minutes === 0) return "0 min read";
  if (minutes < 60) return `${minutes} min read`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min read` : `${hours} h read`;
}
