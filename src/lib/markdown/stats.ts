import { locale, plural, t } from "@/i18n";
import { beginning, readAt, wordsOn } from "../live/signs";

export type TextStats = { words: number; characters: number; lines: number; readingMinutes: number };

const WORDS_PER_MINUTE = 230;

/** A block of code that the page shows as a diagram or a formula. */
const DRAWN = /(?:`{3,}|~{3,})[ \t]*(?:mermaid|math)\b/i;

/** What stands on the page to be read. Signs, addresses and comments do not, and formulas and diagrams have no words to count. */
function toPlainText(source: string): string {
  const lines = source.split("\n");
  let carry = beginning(lines);
  let drawn = false;
  return lines
    .map((line, index) => {
      const { fence, maths } = carry;
      const read = readAt(lines, index, carry);
      carry = read.carry;
      if (carry.fence && !fence) drawn = DRAWN.test(line);
      return maths || (fence && drawn) ? "" : wordsOn(line, read.pieces, false);
    })
    .join("\n");
}

/** Use a numeric count for plural selection and the selected locale's digits for display. */
export function formatCount(count: number, one: string, other: string, vars?: Record<string, string | number>): string {
  return plural(count, one, other, vars).replace(String(count), () => count.toLocaleString(locale()));
}

/** One thing to read, however many parts it has. */
const ADDRESS = /\b(?:https?:\/\/|www\.)\S+/gi;
const NAMED_LETTER = /&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi;
/** Writing without spaces between the words. A dictionary has to find them there. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}ー]+/gu;
/** Letters and digits, with the signs that hold one word together: "isn't", "well-known", "3.5", "and/or". */
const WORD = /[\p{L}\p{M}\p{N}\u00ad\u200c\u200d]+(?:['’.,:_@&/-][\p{L}\p{M}\p{N}\u00ad\u200c\u200d]+)*/gu;

let dictionary: Intl.Segmenter | null | undefined;
/** What has been looked up. It takes a while in a long text, and from one key to the next nearly all of it stays. */
const known = new Map<string, number>();

function lookUp(run: string): number {
  // It knows all of these ways to write, whatever language it is made for.
  dictionary ??= "Segmenter" in Intl ? new Intl.Segmenter("ja", { granularity: "word" }) : null;
  let words = known.get(run);
  if (words === undefined) {
    words = dictionary ? [...dictionary.segment(run)].filter(({ isWordLike }) => isWordLike).length : 1;
    if (known.size > 50_000) known.clear();
    known.set(run, words);
  }
  return words;
}

function countWords(text: string): number {
  let words = 0;
  const spaced = text.replace(ADDRESS, "x").replace(NAMED_LETTER, " ").replace(UNSPACED, (run) => {
    words += lookUp(run);
    return " ";
  });
  return words + (spaced.match(WORD)?.length ?? 0);
}

export function computeStats(source: string): TextStats {
  const words = countWords(toPlainText(source));
  return {
    words,
    // Counted by character, not by UTF-16 unit: an emoji is one, not two.
    characters: source.length - (source.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length ?? 0),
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
