import type { Doc } from "@/lib/storage/doc-store";
import { findMatches } from "./find";

/** One document that contains what was searched for, with the first place it stands. */
export type Hit = { doc: Doc; count: number; before: string; match: string; after: string };

const PLAIN = { caseSensitive: false, wholeWord: false, regex: false };
const oneLine = (text: string) => text.replace(/\s+/g, " ");

/** Searches titles and texts, whatever the case. Documents with the word in their title come first. */
export function searchDocs(docs: readonly Doc[], query: string): Hit[] {
  const wanted = query.trim();
  if (!wanted) return [];
  const named: Hit[] = [];
  const others: Hit[] = [];
  for (const doc of docs) {
    const { matches } = findMatches(doc.content, wanted, PLAIN);
    const inTitle = findMatches(doc.title, wanted, PLAIN).matches.length > 0;
    if (matches.length === 0 && !inTitle) continue;
    const [first] = matches;
    const start = first ? Math.max(0, first.from - 28) : 0;
    (inTitle ? named : others).push({
      doc,
      count: matches.length,
      before: first ? (start > 0 ? "…" : "") + oneLine(doc.content.slice(start, first.from)) : "",
      match: first ? doc.content.slice(first.from, first.to) : "",
      after: first ? oneLine(doc.content.slice(first.to, first.to + 70)) : "",
    });
  }
  return [...named, ...others];
}
