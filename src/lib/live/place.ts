import { DIVIDER, verbatim } from "./signs";
import { type Chunk, chunksOf, spread, twinsOf } from "./twins";

/**
 * Puts every typed word where its typeset twin stands, so that a line drawn anywhere through the
 * two layers cuts the same word on both. The page decides the line breaks; the typed text follows
 * and squeezes its signs in between.
 *
 * Nothing here touches the document: what is on the page comes in as numbers, in pixels from the
 * top left corner of the stage.
 */

export type Rect = { left: number; right: number; top: number; bottom: number };

export type Word = { text: string; left: number; right: number; base: number; size: number; code: boolean; rtl: boolean };

export type Seen = {
  words: readonly Word[];
  /** The cells of a table row, by source line, without their padding. */
  cells: ReadonlyMap<number, Rect[]>;
  rules: ReadonlyMap<number, Rect>;
  /** Blocks of code: the first baseline, and how far it is to the next one. */
  code: ReadonlyMap<number, { left: number; base: number; step: number; size: number }>;
  /** Formulas and diagrams, which do not show the words they are made from. */
  drawn: ReadonlyMap<number, Rect & { maths: boolean }>;
  /** The column running text stands in. */
  column: { left: number; right: number };
  /** Size of running text. */
  size: number;
  width: number;
  rtl: boolean;
};

/** The typewriter. Code is set in the same face on the page, so there it is not tracked. */
export type Face = { width(text: string, size: number, code?: boolean): number };

export type Item = { from: number; to: number; line: number; left: number; width: number; base: number; size: number; code: boolean; rtl: boolean };

export type Placed = {
  /** In the order of the source. Every line has at least one, if only an empty one. */
  items: Item[];
  /** Drawings that are lower than their source, and the height they need. */
  short: { line: number; height: number }[];
  chunks: Chunk[];
  /** For every word of the page, the chunk it came from, or -1. */
  twins: number[];
};

/** Nothing is set closer to the edge of the stage than this. */
const EDGE = 6;
const STEP = 1.6;

type Entry = { from: number; to: number; at: number; weight: number };

const isBar = (source: string, chunk: Chunk) => chunk.to === chunk.from + 1 && chunk.word === "" && source[chunk.from] === "|";

/** How large the typed text has to be, for each size on the page, to take up the same room. */
function ratios(words: readonly Word[], face: Face): (size: number) => number {
  const sizes = new Map<number, { page: number; typed: number }>();
  for (const word of words) {
    if (word.code) continue;
    const key = Math.round(word.size);
    const sum = sizes.get(key) ?? { page: 0, typed: 0 };
    sum.page += word.right - word.left;
    sum.typed += face.width(word.text, word.size);
    sizes.set(key, sum);
  }
  return (size) => {
    const sum = sizes.get(Math.round(size));
    return sum && sum.typed > 0 ? Math.min(0.96, Math.max(0.72, (sum.page / sum.typed) * 0.98)) : 0.86;
  };
}

export function place(source: string, seen: Seen, face: Face): Placed {
  const lines = source.split("\n");
  const starts: number[] = [];
  let offset = 0;
  for (const line of lines) {
    starts.push(offset);
    offset += line.length + 1;
  }
  const chunks = chunksOf(source);
  const twins = twinsOf(
    seen.words.map(({ text }) => text),
    chunks,
  );
  const twin = new Map<Chunk, Word>();
  twins.forEach((chunk, word) => {
    if (chunk !== -1 && !twin.has(chunks[chunk])) twin.set(chunks[chunk], seen.words[word]);
  });
  const byLine: Chunk[][] = lines.map(() => []);
  for (const chunk of chunks) byLine[chunk.line].push(chunk);

  const ratio = ratios(seen.words, face);
  const body = seen.size * ratio(seen.size);
  const items: Item[] = [];
  const short: Placed["short"] = [];

  // Text that runs from right to left is laid out in the mirror and turned round at the end.
  const start = (box: { left: number; right: number }, rtl: boolean) => (rtl ? seen.width - box.right : box.left);
  const end = (box: { left: number; right: number }, rtl: boolean) => (rtl ? seen.width - box.left : box.right);
  const put = (entry: { from: number; to: number }, line: number, at: number, width: number, base: number, size: number, rtl: boolean, code = false) =>
    items.push({ from: entry.from, to: entry.to, line, left: rtl ? seen.width - at - width : at, width, base, size, code, rtl });

  /** Sets one visual line. An entry without a wish of its own follows the one before it. */
  const set = (entries: readonly Entry[], line: number, base: number, size: number, rtl: boolean, min: number, max: number): { first: number; last: number } => {
    const gap = size * 0.32;
    const natural = entries.map(({ from, to }) => face.width(source.slice(from, to), size));
    const needed = natural.reduce((sum, width) => sum + width + gap, -gap);
    const fit = Math.max(0.5, Math.min(1, (max - min) / needed));
    let next = min;
    const wishes = entries.map(({ at, weight }, index) => {
      const width = natural[index] * fit;
      const wish = { at: Number.isNaN(at) ? next : at, width, weight };
      next = wish.at + width + size * fit * 0.58;
      return wish;
    });
    const places = spread(wishes, gap * fit, min, max);
    entries.forEach((entry, index) => put(entry, line, places[index], wishes[index].width, base, size * fit, rtl));
    return { first: places[0], last: places[places.length - 1] + wishes[wishes.length - 1].width };
  };

  /** Signs in front of a line hang in the margin, and shrink when it is narrow. */
  const hang = (signs: readonly Chunk[], line: number, base: number, size: number, rtl: boolean, edge: number) => {
    const gap = size * 0.4;
    const widths = signs.map(({ from, to }) => face.width(source.slice(from, to), size));
    const needed = widths.reduce((sum, width) => sum + width + gap, 0);
    const fit = Math.max(0.5, Math.min(1, (edge - EDGE) / needed));
    let at = edge;
    for (let i = signs.length - 1; i >= 0; i--) {
      at -= (widths[i] + gap) * fit;
      put(signs[i], line, at, widths[i] * fit, base, size * fit, rtl);
    }
  };

  const wish = (chunk: Chunk, word: Word | undefined, size: number): Entry => {
    if (!word) return { from: chunk.from, to: chunk.to, at: Number.NaN, weight: 0.02 };
    // The first letter goes over the first letter. The signs before it stick out to the left.
    const signs = source.slice(chunk.from, chunk.at[0] ?? chunk.from);
    return { from: chunk.from, to: chunk.to, at: start(word, word.rtl) - (signs ? face.width(signs, size) : 0), weight: 1 };
  };

  /** Cuts the chunks of a line where the page breaks it. */
  const rows = (own: readonly Chunk[]) => {
    const lead: Chunk[] = [];
    const cut: { base: number; size: number; rtl: boolean; chunks: Chunk[] }[] = [];
    for (const chunk of own) {
      const word = twin.get(chunk);
      const row = cut.at(-1);
      if (word && (!row || Math.abs(row.base - word.base) > 3)) cut.push({ base: word.base, size: word.size, rtl: word.rtl, chunks: [chunk] });
      else if (row) row.chunks.push(chunk);
      else lead.push(chunk);
    }
    return { lead, cut };
  };
  const typedSize = (word: Word | undefined, size: number) => (word?.code ? body : size * ratio(size));

  const done = new Set<number>();
  const between = new Set<number>();

  for (const block of verbatim(source)) {
    const code = seen.code.get(block.from);
    const drawn = seen.drawn.get(block.from);
    const list = lines.slice(block.from, block.to);
    if (code) {
      list.forEach((text, index) => {
        const line = block.from + index;
        done.add(line);
        put({ from: starts[line], to: starts[line] + text.length }, line, code.left, face.width(text, code.size, true), code.base + (index - 1) * code.step, code.size, false, true);
      });
    } else if (drawn) {
      const longest = Math.max(1, ...list.map((text) => face.width(text, 1)));
      const height = drawn.bottom - drawn.top;
      const room = drawn.maths ? seen.width - 2 * Math.max(EDGE * 3, Math.min(seen.column.left, seen.width - seen.column.right)) : seen.width - drawn.left - EDGE;
      const wanted = drawn.maths ? Math.min(seen.size * 2.2, height / (list.length * STEP)) : body;
      const size = Math.max(seen.size * 0.56, Math.min(Math.max(wanted, body * 0.9), room / longest));
      const step = size * STEP;
      const needed = list.length * step;
      if (needed > height + 1) short.push({ line: block.from, height: Math.ceil(needed) });
      const left = drawn.maths ? Math.max(EDGE, (drawn.left + drawn.right - longest * size) / 2) : drawn.left;
      const top = drawn.top + Math.max(0, height - needed) / 2;
      list.forEach((text, index) => {
        const line = block.from + index;
        done.add(line);
        put({ from: starts[line], to: starts[line] + text.length }, line, left, face.width(text, size), top + index * step + step * 0.68, size, false);
      });
    }
  }

  lines.forEach((text, line) => {
    if (done.has(line)) return;
    const own = byLine[line];
    const cells = seen.cells.get(line);
    const above = seen.cells.get(line - 1);
    const rule = seen.rules.get(line);

    if (cells?.length || (above?.length && DIVIDER.test(text))) {
      const row = cells?.length ? cells : (above ?? []);
      const divider = !cells?.length;
      const rtl = seen.rtl;
      const size = row.length ? typedSize(undefined, twin.get(own.find((chunk) => twin.has(chunk)) ?? own[0])?.size ?? seen.size) : body;
      const words = own.map((chunk) => twin.get(chunk)).filter((word) => word !== undefined);
      const base = divider ? row[0].bottom + size * 0.25 : (words[0]?.base ?? (row[0].top + row[0].bottom) / 2 + size * 0.3);
      const bar = face.width("|", size);
      const leads = own.length > 0 && isBar(source, own[0]);
      let cell = leads ? -1 : 0;
      let last = start(row[0], rtl);
      const inside = new Map<number, Chunk[]>();
      const bars: { chunk: Chunk; before: number }[] = [];
      for (const chunk of own) {
        if (isBar(source, chunk)) bars.push({ chunk, before: ++cell });
        else inside.set(cell, [...(inside.get(cell) ?? []), chunk]);
      }
      const barAt = (index: number) => start(row[index], rtl) - bar * 1.55;
      for (const [index, list] of inside) {
        const box = row[Math.min(Math.max(index, 0), row.length - 1)];
        const min = start(box, rtl);
        const max = index + 1 < row.length ? barAt(index + 1) - size * 0.25 : seen.width - EDGE - bar * 2;
        const { lead, cut } = rows(list);
        if (cut.length === 0) last = set(lead.map((chunk) => ({ from: chunk.from, to: chunk.to, at: Number.NaN, weight: 1 })), line, base, size, rtl, min, max).last;
        else {
          cut[0].chunks.unshift(...lead);
          for (const part of cut) last = set(part.chunks.map((chunk) => wish(chunk, twin.get(chunk), size)), line, part.base, size, rtl, min, max).last;
        }
      }
      for (const { chunk, before } of bars) {
        const at = before < row.length ? Math.max(EDGE / 2, barAt(before)) : Math.max(end(row[row.length - 1], rtl), last) + size * 0.3;
        put(chunk, line, Math.min(at, seen.width - EDGE / 2 - bar), bar, base, size, rtl);
      }
      return;
    }

    if (rule && own.length > 0) {
      const from = own[0].from;
      const to = own[own.length - 1].to;
      const width = face.width(source.slice(from, to), body);
      put({ from, to }, line, (rule.left + rule.right - width) / 2, width, (rule.top + rule.bottom) / 2 + body * 0.25, body, false);
      return;
    }

    const { lead, cut } = rows(own);
    if (cut.length === 0) {
      between.add(line);
      return;
    }
    cut.forEach((row, index) => {
      const size = typedSize(twin.get(row.chunks[0]), row.size);
      const entries = row.chunks.map((chunk) => wish(chunk, twin.get(chunk), size));
      const { first } = set(entries, line, row.base, size, row.rtl, entries[0].at, seen.width - EDGE);
      if (index === 0 && lead.length > 0) hang(lead, line, row.base, size, row.rtl, first);
    });
  });

  // Lines that are nowhere on the page, empty ones above all, share the room between their neighbours.
  const low = (line: number) => Math.max(...items.filter((item) => item.line === line).map((item) => item.base));
  const high = (line: number) => Math.min(...items.filter((item) => item.line === line).map((item) => item.base));
  const loose: Item[] = [];
  for (let line = 0; line < lines.length; line++) {
    if (!between.has(line)) continue;
    let to = line;
    while (between.has(to)) to++;
    const count = to - line;
    const step = body * STEP * 1.15;
    const before = line > 0 ? low(line - 1) : null;
    const after = to < lines.length ? high(to) : null;
    const top = before ?? (after === null ? body : after - (count + 1) * step);
    const distance = after !== null && before !== null ? (after - before) / (count + 1) : step;
    const size = Math.max(body * 0.55, Math.min(body, distance / 1.15));
    for (let i = 0; i < count; i++) {
      const at = line + i;
      const base = top + (i + 1) * distance;
      const min = start(seen.column, seen.rtl);
      const kept = items.length;
      if (byLine[at].length === 0) put({ from: starts[at], to: starts[at] + lines[at].length }, at, min, 0, base, size, seen.rtl);
      else set(byLine[at].map((chunk) => ({ from: chunk.from, to: chunk.to, at: Number.NaN, weight: 1 })), at, base, size, seen.rtl, min, seen.width - EDGE);
      loose.push(...items.splice(kept));
    }
    line = to - 1;
  }
  items.push(...loose);
  items.sort((a, b) => a.from - b.from || a.to - b.to);
  return { items, short, chunks, twins };
}

/** The item an offset of the source belongs to: the one it is in, or the last one before it on its line. */
export function itemAt(items: readonly Item[], source: string, offset: number): Item | null {
  let low = 0;
  let high = items.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (items[middle].from <= offset) low = middle;
    else high = middle - 1;
  }
  const item = items[low];
  if (!item) return null;
  // Spaces in front of the first word of a line belong to that line, not to the one above.
  if (offset > item.to && source.slice(item.to, offset).includes("\n")) return items[low + 1] ?? item;
  return item;
}

/** How far from the left an offset stands on the typed side. */
export function caretAt(items: readonly Item[], source: string, offset: number, face: Face): { left: number; item: Item } | null {
  const item = itemAt(items, source, offset);
  if (!item) return null;
  const width = (from: number, to: number) => face.width(source.slice(from, to), item.size, item.code);
  let along: number;
  if (offset < item.from) along = -width(offset, item.from);
  else if (offset <= item.to) along = width(item.from, offset);
  else {
    along = item.width + width(item.to, offset);
    const next = items[items.indexOf(item) + 1];
    if (next && next.line === item.line && Math.abs(next.base - item.base) < 3) {
      const room = item.rtl ? item.left - (next.left + next.width) : next.left - (item.left + item.width);
      along = item.width + Math.min(along - item.width, Math.max(0, room));
    }
  }
  return { left: item.rtl ? item.left + item.width - along : item.left + along, item };
}

/** The offset nearest to a point on the typed side. */
export function offsetNear(items: readonly Item[], source: string, x: number, y: number, face: Face): number {
  let best: Item | null = null;
  let least = Number.POSITIVE_INFINITY;
  for (const item of items) {
    const top = item.base - item.size;
    const bottom = item.base + item.size * 0.45;
    const down = y < top ? top - y : y > bottom ? y - bottom : 0;
    const across = x < item.left ? item.left - x : x > item.left + item.width ? x - item.left - item.width : 0;
    const distance = down * 1000 + across;
    if (distance < least) {
      least = distance;
      best = item;
    }
  }
  if (!best) return 0;
  const text = source.slice(best.from, best.to);
  const along = best.rtl ? best.left + best.width - x : x - best.left;
  let nearest = 0;
  let off = Number.POSITIVE_INFINITY;
  let at = 0;
  // Step by whole characters, so that the caret never lands inside an emoji.
  for (const c of ["", ...text]) {
    at += c.length;
    const distance = Math.abs(face.width(text.slice(0, at), best.size, best.code) - along);
    if (distance < off) {
      off = distance;
      nearest = at;
    }
  }
  return best.from + nearest;
}

/** The offset one visual line up or down, as near as possible to `x`; null at the first and last line. */
export function lineUp(items: readonly Item[], source: string, offset: number, x: number, up: boolean, face: Face): number | null {
  const here = itemAt(items, source, offset);
  if (!here) return null;
  let base: number | null = null;
  for (const item of items) {
    const away = up ? here.base - item.base : item.base - here.base;
    if (away > 3 && (base === null || away < Math.abs(base - here.base))) base = item.base;
  }
  if (base === null) return null;
  const line = base;
  return offsetNear(
    items.filter((item) => Math.abs(item.base - line) <= 3),
    source,
    x,
    line,
    face,
  );
}
