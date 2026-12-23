import { changeBetween } from "@/lib/editor/steps";
import { deriveTitle } from "@/lib/title";
import type { StoredDoc } from "./db";
import type { Left } from "./last";

/** Two pages can hold the same document. What both have written since they last agreed goes together here. */

/** Whether two states of a document are one and the same. */
export const same = (a: StoredDoc, b: StoredDoc): boolean =>
  a.updatedAt === b.updatedAt && a.title === b.title && a.autoTitle === b.autoTitle && a.folder === b.folder && Boolean(a.sample) === Boolean(b.sample) && a.content === b.content;

/**
 * One text that two pages have gone on writing, with the changes of both in it. Null when they touch,
 * unless both have only added something there: then only a person can tell which words are right.
 */
export function together(base: string, mine: string, theirs: string): string | null {
  if (mine === theirs || theirs === base) return mine;
  if (mine === base) return theirs;
  const a = changeBetween(base, theirs);
  const b = changeBetween(base, mine);
  // Added at the same place, the words of the other page come first, because they were stored first.
  const [first, second] = a.from <= b.from ? [a, b] : [b, a];
  const end = first.from + first.gone.length;
  if (end > second.from || (end === second.from && (first.gone || second.gone))) return null;
  const between = base.slice(end, second.from);
  // Two words that were typed at the same place must not grow together.
  const gap = !between && /\S$/.test(first.came) && /^\S/.test(second.came) ? " " : "";
  return base.slice(0, first.from) + first.came + between + gap + second.came + base.slice(second.from + second.gone.length);
}

/** How many letters have to change to make one text of the other. */
export function distance(from: StoredDoc, to: StoredDoc): number {
  const { gone, came } = changeBetween(from.content, to.content);
  return gone.length + came.length;
}

/** Whether words of the first text are missing in the second. */
export const takesAway = (from: Pick<StoredDoc, "content">, to: Pick<StoredDoc, "content">): boolean => changeBetween(from.content, to.content).gone.trim() !== "";

export type Merged = {
  doc: StoredDoc;
  /** True when the text of the other page did not go into it. */
  lost: boolean;
};

/** `base` is what both have started from, if that is known. Where they cannot go together, `mine` goes on. */
export function merge(base: StoredDoc | undefined, mine: StoredDoc, theirs: StoredDoc, now = Date.now()): Merged {
  const content = base ? together(base.content, mine.content, theirs.content) : mine.content === theirs.content ? mine.content : null;
  /** What this page has not touched is as the other one has it. */
  const pick = <Key extends "title" | "autoTitle" | "folder">(key: Key): StoredDoc[Key] => (base && mine[key] === base[key] ? theirs[key] : mine[key]);
  const doc: StoredDoc = {
    ...mine,
    title: pick("title"),
    autoTitle: pick("autoTitle"),
    sample: Boolean(mine.sample && theirs.sample),
    content: content ?? mine.content,
    // A state of its own, later than both.
    updatedAt: Math.max(now, mine.updatedAt, theirs.updatedAt + 1),
    here: Math.max(now, mine.here ?? 0, theirs.here ?? 0),
  };
  const folder = pick("folder");
  if (folder) doc.folder = folder;
  else delete doc.folder;
  if (doc.autoTitle) doc.title = deriveTitle(doc.content);
  return { doc, lost: content === null };
}

/** The document a closed page has left behind. Of a very long text it has left only what changed, which needs the text it was changed in. */
function whole({ doc, base, cut }: Left, stored: StoredDoc | undefined): StoredDoc | null {
  if (!doc || !cut) return doc;
  if (!stored || stored.updatedAt !== base || stored.content.length !== cut.size) return null;
  return { ...doc, content: stored.content.slice(0, cut.from) + doc.content + stored.content.slice(cut.from + cut.gone) };
}

export type Settled = {
  /** What the document is from now on. Null when it is to be deleted, undefined when it stays as it is. */
  doc?: StoredDoc | null;
  /** A text that is not in the document now, and that must not get lost. */
  aside?: StoredDoc;
};

/**
 * Puts what a closed page has left behind in its place. `stored` is what the database holds, and
 * `mine` what this page has made of that and not saved yet.
 */
export function settle(left: Left, stored: StoredDoc | undefined, mine: StoredDoc | undefined): Settled {
  if (!left.doc) {
    // Deleted there. When someone has gone on writing in it since, it stays.
    return stored && !mine && stored.updatedAt === left.base ? { doc: null } : {};
  }
  const theirs = whole(left, stored);
  if (!theirs) {
    // The database may have it already. Otherwise the words that were typed are all there is.
    return stored?.updatedAt === left.doc.updatedAt ? {} : stored || mine ? { aside: left.doc } : { doc: left.doc };
  }
  if (stored && stored.updatedAt === left.base) {
    if (!mine) return same(stored, theirs) ? {} : { doc: theirs };
    const { doc, lost } = merge(stored, mine, theirs);
    return lost ? { doc, aside: theirs } : { doc };
  }
  const now = mine ?? stored;
  if (!now) return { doc: theirs };
  if (now.content === theirs.content) return {};
  // Both have gone on from different texts. The later one stays the document.
  return mine || now.updatedAt >= theirs.updatedAt ? { aside: theirs } : { doc: theirs, aside: now };
}
