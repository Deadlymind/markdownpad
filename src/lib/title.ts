import { t } from "@/i18n";
import { begin, frontMatterEnd, readAt, wordsOn } from "./live/signs";

/** A title is one line of at most this many letters. */
const LONGEST = 80;
/** How many lines are read before the first line of text has to do. */
const PATIENCE = 40;

/** Not in the middle of a sign that takes two places. */
const cut = (text: string): string => text.slice(0, LONGEST).replace(/[\uD800-\uDBFF]$/, "").trimEnd();

/** The title in the front matter, the first heading, or failing that the first line of text. */
export function deriveTitle(content: string): string {
  const lines = content.split("\n", 240);
  const end = frontMatterEnd(lines);
  for (const line of lines.slice(1, end)) {
    const named = /^title:\s*(["']?)(.+?)\1\s*$/i.exec(line)?.[2];
    if (named) return cut(named);
  }
  const first = end ? end + 1 : 0;
  let carry = begin;
  let fallback = "";
  for (let at = first; at < Math.min(lines.length, first + PATIENCE); at++) {
    const { fence, maths, aside } = carry;
    const read = readAt(lines, at, carry);
    carry = read.carry;
    const text = cut(wordsOn(lines[at], read.pieces).replace(/\s+/g, " ").trim());
    if (!text) continue;
    // In a block of code the sign means something else.
    if (!fence && !maths && !aside && /^ {0,3}#{1,6}[ \t]/.test(lines[at])) return text;
    fallback ||= text;
  }
  return fallback || t("Untitled");
}
