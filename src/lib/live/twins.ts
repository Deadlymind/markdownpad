import { common } from "../compare/diff";
import { readSource } from "./signs";

/**
 * Finds, for every typed word, its twin on the typeset page. The page is made by the real Markdown
 * engine, which does not say where a word came from, so the two texts are laid side by side: the
 * source cut into chunks between spaces, the page into words, both in reading order.
 */

export type Chunk = {
  /** Where the chunk stands in the source. */
  from: number;
  to: number;
  line: number;
  /** What of it reaches the page, and "" for a chunk of nothing but signs. */
  word: string;
  /** Where in the source each character of `word` is. */
  at: number[];
};

const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff00-\uffef]/u;

/** Cuts a text at its spaces, and between the characters of scripts that do without. */
export function wordsOf(text: string): { from: number; to: number }[] {
  const found: { from: number; to: number }[] = [];
  let from = -1;
  let last = "";
  let i = 0;
  for (const c of text) {
    if (/\s/.test(c)) {
      if (from !== -1) found.push({ from, to: i });
      from = -1;
    } else if (from === -1) from = i;
    else if (WIDE.test(c) || WIDE.test(last)) {
      found.push({ from, to: i });
      from = i;
    }
    last = c;
    i += c.length;
  }
  if (from !== -1) found.push({ from, to: i });
  return found;
}

/** Cuts the source the same way, with the signs left on the words they belong to. */
export function chunksOf(source: string): Chunk[] {
  const chunks: Chunk[] = [];
  let offset = 0;
  const pieces = readSource(source);
  source.split("\n").forEach((line, number) => {
    let open: Chunk | null = null;
    let last = "";
    const close = (at: number) => {
      if (open) chunks.push({ ...open, to: at });
      open = null;
      last = "";
    };
    for (const piece of pieces[number]) {
      const shown = piece.kind === "text" || piece.kind === "code";
      const box = piece.kind === "sign" && piece.to - piece.from === 3 && line[piece.from] === "[";
      let i = piece.from;
      for (const c of line.slice(piece.from, piece.to)) {
        const here = offset + i;
        i += c.length;
        // An empty box, "[ ]", has a space in it that is part of the sign.
        if (/\s/.test(c) && !box) {
          close(here);
          continue;
        }
        // A pipe between two cells belongs to neither of them.
        if (piece.kind === "sign" && c === "|") {
          close(here);
          chunks.push({ from: here, to: here + 1, line: number, word: "", at: [] });
          continue;
        }
        if (open && shown && last && (WIDE.test(c) || WIDE.test(last))) close(here);
        open ??= { from: here, to: here, line: number, word: "", at: [] };
        if (!shown) continue;
        const target: Chunk = open;
        for (let unit = 0; unit < c.length; unit++) target.at.push(here + unit);
        target.word += c;
        last = c;
      }
    }
    close(offset + line.length);
    offset += line.length + 1;
  });
  return chunks;
}

/** Compares by letters and digits, so that a stray star or an escaped sign does not part two twins. */
const bare = (word: string) => word.replace(/[^\p{L}\p{N}]+/gu, "") || word;

/** For every word of the page, the index of the chunk it came from, or -1. */
export function twinsOf(words: readonly string[], chunks: readonly Chunk[]): number[] {
  const typed = chunks.map((chunk, index) => ({ word: bare(chunk.word), index })).filter(({ word }) => word !== "");
  const twins = new Array<number>(words.length).fill(-1);
  for (const [a, b] of common(words.map(bare), typed.map(({ word }) => word))) twins[a] = typed[b].index;
  return twins;
}

export type Wish = {
  /** Where the item would like to start. */
  at: number;
  width: number;
  /** How much its place matters. A lone sign gives way to a word. */
  weight?: number;
};

/**
 * Finds room for signs between words that have none to spare. Every item stands as close as
 * possible to where it wants to be, in order, and never closer to its neighbour than `gap`.
 * This is a least squares fit under order, solved by pooling neighbours that push each other.
 */
export function spread(wishes: readonly Wish[], gap: number, min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY): number[] {
  const before: number[] = [];
  let used = 0;
  for (const { width } of wishes) {
    before.push(used);
    used += width + gap;
  }
  const pools: { sum: number; weight: number; count: number }[] = [];
  wishes.forEach(({ at, weight = 1 }, index) => {
    let pool = { sum: (at - before[index]) * weight, weight, count: 1 };
    for (let left = pools.at(-1); left && left.sum / left.weight > pool.sum / pool.weight; left = pools.at(-1)) {
      pools.pop();
      pool = { sum: left.sum + pool.sum, weight: left.weight + pool.weight, count: left.count + pool.count };
    }
    pools.push(pool);
  });
  // The last item has to end before `max`, the first may not start before `min`. If both cannot be had, the start wins.
  const latest = max - (used - gap);
  const places: number[] = [];
  for (const { sum, weight, count } of pools) {
    const place = Math.max(min, Math.min(latest, sum / weight));
    for (let i = 0; i < count; i++) places.push(place + before[places.length]);
  }
  return places;
}
