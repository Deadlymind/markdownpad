/**
 * Compares two texts word by word. Lines are paired first, which keeps long documents fast; only
 * the lines that differ are then taken apart into words.
 */

export type Part = { kind: "same" | "out" | "in"; text: string };

type Pair = readonly [a: number, b: number];

/** Beyond this many differences a stretch counts as rewritten. It bounds both time and memory. */
const MOST_EDITS = 1200;

/** Longest common subsequence by Myers' greedy algorithm, or null when the two are too different. */
function myers<T>(a: readonly T[], b: readonly T[], a0: number, a1: number, b0: number, b1: number): Pair[] | null {
  const n = a1 - a0;
  const m = b1 - b0;
  if (n === 0 || m === 0) return [];
  const limit = Math.min(n + m, MOST_EDITS);
  const middle = limit + 1;
  const reach = new Int32Array(2 * limit + 3);
  const trace: Int32Array[] = [];
  for (let d = 0; d <= limit; d++) {
    trace.push(reach.slice(middle - d - 1, middle + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && reach[middle + k - 1] < reach[middle + k + 1]) ? reach[middle + k + 1] : reach[middle + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[a0 + x] === b[b0 + y]) {
        x++;
        y++;
      }
      reach[middle + k] = x;
      if (x < n || y < m) continue;
      // Arrived: walk the trace back to the start and collect the matches on the way.
      const pairs: Pair[] = [];
      for (let step = d; step > 0; step--) {
        const before = trace[step];
        const at = (diagonal: number) => before[diagonal + step + 1];
        const diagonal = x - y;
        const from = diagonal === -step || (diagonal !== step && at(diagonal - 1) < at(diagonal + 1)) ? diagonal + 1 : diagonal - 1;
        const startX = at(from);
        const startY = startX - from;
        while (x > startX && y > startY && x > 0 && y > 0 && a[a0 + x - 1] === b[b0 + y - 1] && x - 1 >= (from < diagonal ? startX + 1 : startX) && y - 1 >= (from > diagonal ? startY + 1 : startY)) {
          x--;
          y--;
          pairs.push([a0 + x, b0 + y]);
        }
        x = startX;
        y = startY;
      }
      while (x > 0 && y > 0) {
        x--;
        y--;
        pairs.push([a0 + x, b0 + y]);
      }
      return pairs.reverse();
    }
  }
  return null;
}

/** Pairs of items that occur once on each side, in an order both sides agree on. Good anchors for long lists. */
function anchors<T>(a: readonly T[], b: readonly T[], a0: number, a1: number, b0: number, b1: number): Pair[] {
  const seen = new Map<T, { a: number; b: number; countA: number; countB: number }>();
  for (let i = a0; i < a1; i++) {
    const entry = seen.get(a[i]);
    if (entry) entry.countA++;
    else seen.set(a[i], { a: i, b: -1, countA: 1, countB: 0 });
  }
  for (let i = b0; i < b1; i++) {
    const entry = seen.get(b[i]);
    if (!entry) continue;
    entry.countB++;
    entry.b = i;
  }
  const once = [...seen.values()].filter((entry) => entry.countA === 1 && entry.countB === 1).sort((x, y) => x.a - y.a);
  // Longest run in which b rises as well (patience sorting).
  const piles: number[] = [];
  const back = new Array<number>(once.length).fill(-1);
  once.forEach((entry, index) => {
    let low = 0;
    let high = piles.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (once[piles[mid]].b < entry.b) low = mid + 1;
      else high = mid;
    }
    if (low > 0) back[index] = piles[low - 1];
    piles[low] = index;
  });
  const chain: Pair[] = [];
  for (let index = piles.at(-1) ?? -1; index !== -1; index = back[index]) chain.push([once[index].a, once[index].b]);
  return chain.reverse();
}

/** Pairs of equal items, in order. */
export function common<T>(a: readonly T[], b: readonly T[]): Pair[] {
  const found: Pair[] = [];
  const walk = (a0: number, a1: number, b0: number, b1: number) => {
    while (a0 < a1 && b0 < b1 && a[a0] === b[b0]) found.push([a0++, b0++]);
    const tail: Pair[] = [];
    while (a0 < a1 && b0 < b1 && a[a1 - 1] === b[b1 - 1]) tail.push([--a1, --b1]);
    if (a0 < a1 && b0 < b1) {
      const direct = a1 - a0 + b1 - b0 <= 4000 ? myers(a, b, a0, a1, b0, b1) : null;
      if (direct) found.push(...direct);
      else {
        let fromA = a0;
        let fromB = b0;
        const fixed = anchors(a, b, a0, a1, b0, b1);
        for (const [x, y] of fixed) {
          walk(fromA, x, fromB, y);
          found.push([x, y]);
          fromA = x + 1;
          fromB = y + 1;
        }
        if (fixed.length) walk(fromA, a1, fromB, b1);
        else found.push(...(myers(a, b, a0, a1, b0, b1) ?? []));
      }
    }
    for (let i = tail.length - 1; i >= 0; i--) found.push(tail[i]);
  };
  walk(0, a.length, 0, b.length);
  return found;
}

/** Words, runs of space and single signs. Scripts without spaces are taken character by character. */
export function words(text: string): string[] {
  return text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|(?:(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])[\p{L}\p{N}\p{M}])+(?:['’-](?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])[\p{L}\p{N}\p{M}]+)*|\n|[^\S\n]+|[^\s\p{L}\p{N}\p{M}]/gu) ?? [];
}

function add(parts: Part[], kind: Part["kind"], text: string): void {
  if (!text) return;
  const last = parts.at(-1);
  if (last?.kind === kind) last.text += text;
  else parts.push({ kind, text });
}

/**
 * A lone space or "the" that both sides happen to share breaks one change into confetti. Such
 * crumbs are read as part of the change around them, and each change then says first what went
 * and then what came.
 */
function tidy(parts: readonly Part[]): Part[] {
  const out: Part[] = [];
  let gone = "";
  let come = "";
  const flush = () => {
    // What both begin or end with did not change.
    let head = 0;
    while (head < gone.length && head < come.length && gone[head] === come[head] && /\s/.test(gone[head])) head++;
    add(out, "same", gone.slice(0, head));
    let tail = 0;
    while (tail < gone.length - head && tail < come.length - head && gone.at(-1 - tail) === come.at(-1 - tail) && /\s/.test(gone.at(-1 - tail) ?? "")) tail++;
    add(out, "out", gone.slice(head, gone.length - tail));
    add(out, "in", come.slice(head, come.length - tail));
    add(out, "same", tail ? gone.slice(gone.length - tail) : "");
    gone = "";
    come = "";
  };
  parts.forEach((part, index) => {
    if (part.kind === "out") gone += part.text;
    else if (part.kind === "in") come += part.text;
    else {
      const small = part.text.trim().length <= 3 && !part.text.includes("\n");
      const inside = (gone || come) && index < parts.length - 1;
      if (small && inside && gone.trim() && come.trim()) {
        gone += part.text;
        come += part.text;
      } else {
        flush();
        add(out, "same", part.text);
      }
    }
  });
  flush();
  return out;
}

function between(before: string, after: string): Part[] {
  if (!before || !after) return [{ kind: before ? "out" : "in", text: before || after }];
  const a = words(before);
  const b = words(after);
  const parts: Part[] = [];
  let x = 0;
  let y = 0;
  for (const [i, j] of [...common(a, b), [a.length, b.length] as const]) {
    add(parts, "out", a.slice(x, i).join(""));
    add(parts, "in", b.slice(y, j).join(""));
    if (i < a.length) add(parts, "same", a[i]);
    x = i + 1;
    y = j + 1;
  }
  return tidy(parts);
}

/** What has to be crossed out in `before` and written in to arrive at `after`. */
export function compare(before: string, after: string): Part[] {
  if (before === after) return before ? [{ kind: "same", text: before }] : [];
  const lines = (text: string) => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const a = lines(before);
  const b = lines(after);
  const parts: Part[] = [];
  let x = 0;
  let y = 0;
  for (const [i, j] of [...common(a, b), [a.length, b.length] as const]) {
    if (i > x || j > y) for (const part of between(a.slice(x, i).join(""), b.slice(y, j).join(""))) add(parts, part.kind, part.text);
    if (i < a.length) add(parts, "same", a[i]);
    x = i + 1;
    y = j + 1;
  }
  return parts;
}

const isWord = /[\p{L}\p{N}]/u;
const count = (text: string) => words(text).filter((word) => isWord.test(word)).length;

/** How many words went and how many came. */
export function tally(parts: readonly Part[]): { gone: number; come: number } {
  let gone = 0;
  let come = 0;
  for (const part of parts) {
    if (part.kind === "out") gone += count(part.text);
    else if (part.kind === "in") come += count(part.text);
  }
  return { gone, come };
}

export type Stretch = { kind: "parts"; parts: Part[] } | { kind: "fold"; text: string; lines: number };

/** Folds long unchanged passages, leaving `around` lines on either side of every change. */
export function fold(parts: readonly Part[], around = 2): Stretch[] {
  const out: Stretch[] = [];
  let open: Part[] = [];
  const close = () => {
    if (open.length) out.push({ kind: "parts", parts: open });
    open = [];
  };
  parts.forEach((part, index) => {
    const lines = part.kind === "same" ? (part.text.match(/[^\n]*\n|[^\n]+$/g) ?? []) : [];
    const lead = index === 0 ? 0 : around + 1;
    const trail = index === parts.length - 1 ? 0 : around + 1;
    if (part.kind !== "same" || lines.length < lead + trail + 4) {
      open.push(part);
      return;
    }
    const first = lines.slice(0, lead).join("");
    const last = trail ? lines.slice(-trail).join("") : "";
    const inside = lines.slice(lead, lines.length - trail);
    if (first) open.push({ kind: "same", text: first });
    close();
    out.push({ kind: "fold", text: inside.join(""), lines: inside.length });
    if (last) open.push({ kind: "same", text: last });
  });
  close();
  return out;
}
