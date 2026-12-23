/**
 * Tells the signs of Markdown from the words they stand around, one line at a time.
 *
 * Two places need to know. The source pane colours the signs while someone types, so a line has to
 * be readable without looking at the whole document. The home page lays every typed word over its
 * typeset twin, and for that it has to know which characters reach the page at all.
 */

export type Kind =
  /** Reaches the page. */
  | "text"
  /** Disappears when the page is typeset: `#`, `**`, `|`. */
  | "sign"
  /** Link targets and the names of code languages. Not on the page either, and quieter. */
  | "address"
  /** Code and formulas, taken as they are. */
  | "code"
  /** Comments and front matter. */
  | "aside";

export type Piece = { from: number; to: number; kind: Kind };

/** What a line has to know about the lines above it. */
export type Carry = {
  /** The fence that opened the code block this line is in, or "". */
  fence: string;
  maths: boolean;
  aside: "" | "front" | "comment";
  table: boolean;
  /** The line above was running text, so a row of dashes or equals signs underlines it. */
  text: boolean;
};

export const begin: Carry = { fence: "", maths: false, aside: "", table: false, text: false };

export const sameCarry = (a: Carry, b: Carry): boolean => a.fence === b.fence && a.maths === b.maths && a.aside === b.aside && a.table === b.table && a.text === b.text;

const kinds: readonly Kind[] = ["text", "sign", "address", "code", "aside"];
const SIGN = 1;
const ADDRESS = 2;
const CODE = 3;
const ASIDE = 4;

/** `| --- | :---: |` */
export const DIVIDER = /^[ \t>]*(?=[^|]*\|)\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
const RULE = /^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const PREFIX = /^([ \t]*)(?:(>)|([-*+])(?=[ \t]|$)|(\d{1,9}[.)])(?=[ \t]|$))/;
const TASK = /^([ \t]+)\[[ xX]\](?=[ \t]|$)/;
const PUNCTUATION = /[!-/:-@[-`{-~\p{P}\p{S}]/u;
const SPACE = /\s/;

const escaped = (line: string, at: number): boolean => {
  let slashes = 0;
  while (line[at - 1 - slashes] === "\\") slashes++;
  return slashes % 2 === 1;
};

/** Positions of the pipes that separate cells. A pipe with a backslash is part of the text. */
export function pipes(line: string, from = 0): number[] {
  const found: number[] = [];
  for (let at = line.indexOf("|", from); at !== -1; at = line.indexOf("|", at + 1)) if (!escaped(line, at)) found.push(at);
  return found;
}

/** The words of a link are not longer than this. A line full of brackets would otherwise be read again from every one of them. */
const LONGEST = 1000;

/** Where the bracket opened at `at` closes, or -1. Nested brackets, code and escapes are stepped over. */
function closing(line: string, at: number, limit: number, open: string, close: string): number {
  if (line.indexOf(close, at) === -1) return -1;
  const end = open === "[" ? Math.min(limit, at + LONGEST) : limit;
  let depth = 0;
  for (let i = at; i < end; i++) {
    const c = line[i];
    if (c === "\\") i++;
    else if (c === "`" && open === "[") {
      const run = /^`+/.exec(line.slice(i))?.[0].length ?? 1;
      const stop = codeEnd(line, i + run, end, run);
      i = stop === -1 ? i + run - 1 : stop + run - 1;
    } else if (c === open) depth++;
    else if (c === close && --depth === 0) return i;
  }
  return -1;
}

/** Start of the next run of exactly `length` backticks, or -1. */
function codeEnd(line: string, from: number, end: number, length: number): number {
  for (let i = from; i < end; i++) {
    if (line[i] !== "`") continue;
    let run = 1;
    while (line[i + run] === "`") run++;
    if (run === length && i + run <= end) return i;
    i += run - 1;
  }
  return -1;
}

type Run = { at: number; left: number; count: number; char: string; opens: boolean; closes: boolean };

function inline(line: string, from: number, end: number, paint: (from: number, to: number, kind: number) => void): void {
  const runs: Run[] = [];
  let i = from;
  while (i < end) {
    const c = line[i];
    const rest = line.slice(i, end);

    if (c === "\\" && i + 1 < end && /[!-/:-@[-`{-~]/.test(line[i + 1])) {
      paint(i, i + 1, SIGN);
      i += 2;
      continue;
    }

    if (c === "`") {
      const run = /^`+/.exec(rest)?.[0].length ?? 1;
      const stop = codeEnd(line, i + run, end, run);
      if (stop !== -1) {
        paint(i, i + run, SIGN);
        paint(i + run, stop, CODE);
        paint(stop, stop + run, SIGN);
        i = stop + run;
      } else i += run;
      continue;
    }

    if (c === "$" && i + 1 < end && !SPACE.test(line[i + 1]) && line[i + 1] !== "$") {
      let stop = -1;
      for (let j = i + 1; j < end; j++) {
        if (line[j] === "\\") j++;
        else if (line[j] === "$" && !SPACE.test(line[j - 1]) && !/\d/.test(line[j + 1] ?? "")) {
          stop = j;
          break;
        }
      }
      if (stop !== -1) {
        paint(i, i + 1, SIGN);
        paint(i + 1, stop, CODE);
        paint(stop, stop + 1, SIGN);
        i = stop + 1;
        continue;
      }
    }

    if (c === "<") {
      const comment = /^<!--[\s\S]*?-->/.exec(rest)?.[0];
      const link = comment ? undefined : /^<(?:[a-z][a-z0-9+.-]{1,31}:[^\s<>]*|[^\s<>@]+@[^\s<>@]+)>/i.exec(rest)?.[0];
      const tag = comment || link ? undefined : /^<\/?[a-z][a-z0-9-]*(?:\s[^<>]*)?\/?>/i.exec(rest)?.[0];
      if (comment) paint(i, i + comment.length, ASIDE);
      else if (link) {
        paint(i, i + 1, SIGN);
        paint(i + link.length - 1, i + link.length, SIGN);
      } else if (tag) paint(i, i + tag.length, SIGN);
      if (comment || link || tag) {
        i += (comment ?? link ?? tag ?? "").length;
        continue;
      }
    }

    if (c === "[" || (c === "!" && line[i + 1] === "[")) {
      const picture = c === "!";
      const open = picture ? i + 1 : i;
      const note = picture ? null : /^\[\^[^\]\s]+\]/.exec(rest);
      if (note) {
        paint(i, i + note[0].length, SIGN);
        i += note[0].length;
        continue;
      }
      const close = closing(line, open, end, "[", "]");
      if (close !== -1) {
        let stop = -1;
        if (line[close + 1] === "(") stop = closing(line, close + 1, end, "(", ")");
        else if (line[close + 1] === "[") stop = closing(line, close + 1, end, "[", "]");
        if (stop !== -1) {
          paint(i, open + 1, SIGN);
          if (picture) paint(open + 1, close, ADDRESS);
          else inline(line, open + 1, close, paint);
          paint(close, close + 2, SIGN);
          paint(close + 2, stop, ADDRESS);
          paint(stop, stop + 1, SIGN);
          i = stop + 1;
          continue;
        }
      }
    }

    if (c === "*" || c === "_" || c === "~") {
      let count = 1;
      while (i + count < end && line[i + count] === c) count++;
      const before = i > from ? line[i - 1] : " ";
      const after = i + count < end ? line[i + count] : " ";
      const spaceBefore = SPACE.test(before);
      const spaceAfter = SPACE.test(after);
      const pointBefore = PUNCTUATION.test(before);
      const pointAfter = PUNCTUATION.test(after);
      const leading = !spaceAfter && (!pointAfter || spaceBefore || pointBefore);
      const trailing = !spaceBefore && (!pointBefore || spaceAfter || pointAfter);
      runs.push({
        at: i,
        left: count,
        count,
        char: c,
        opens: leading && (c !== "_" || !trailing || pointBefore),
        closes: trailing && (c !== "_" || !leading || pointAfter),
      });
      i += count;
      continue;
    }

    i++;
  }

  // Pair the stars, underscores and tildes, the nearest ones first, the way CommonMark does.
  /** For each sort of closing run, how far back it is known that nothing opens it. */
  const looked = new Map<string, number>();
  for (let c = 0; c < runs.length; c++) {
    const closer = runs[c];
    if (!closer.closes) continue;
    const sort = `${closer.char}${closer.opens}${closer.count % 3}${closer.count > 1}`;
    const floor = looked.get(sort) ?? 0;
    for (let o = c - 1; o >= floor && closer.left > 0; ) {
      const opener = runs[o];
      const odd = (opener.closes || closer.opens) && (opener.count + closer.count) % 3 === 0 && (opener.count % 3 !== 0 || closer.count % 3 !== 0);
      if (opener.char !== closer.char || !opener.opens || opener.left === 0 || odd) {
        o--;
        continue;
      }
      const pair = opener.left >= 2 && closer.left >= 2 ? 2 : 1;
      if (closer.char === "~" && pair < 2) {
        o--;
        continue;
      }
      // The opening run gives away the characters next to the word, and so does the closing one.
      const used = closer.count - closer.left;
      paint(opener.at + opener.left - pair, opener.at + opener.left, SIGN);
      paint(closer.at + used, closer.at + used + pair, SIGN);
      opener.left -= pair;
      closer.left -= pair;
      for (let between = o + 1; between < c; between++) runs[between].left = 0;
      if (opener.left === 0) o--;
    }
    if (closer.left > 0) looked.set(sort, c);
  }
}

/** Splits one line into signs and words. `next` is the line below: it decides whether this one heads a table. */
export function readLine(line: string, carry: Carry, next = ""): { pieces: Piece[]; carry: Carry } {
  const marks = new Uint8Array(line.length);
  const paint = (from: number, to: number, kind: number) => marks.fill(kind, Math.max(0, from), Math.min(line.length, to));
  const done = (after: Partial<Carry> = {}) => {
    const pieces: Piece[] = [];
    for (let i = 0; i < line.length; ) {
      let to = i + 1;
      while (to < line.length && marks[to] === marks[i]) to++;
      pieces.push({ from: i, to, kind: kinds[marks[i]] });
      i = to;
    }
    return { pieces, carry: { ...begin, ...after } };
  };

  if (carry.aside === "front") {
    paint(0, line.length, ASIDE);
    return done(/^(?:---|\.\.\.)[ \t]*$/.test(line) ? {} : { aside: "front" });
  }
  let at = 0;
  if (carry.aside === "comment") {
    const end = line.indexOf("-->");
    if (end === -1) {
      paint(0, line.length, ASIDE);
      return done({ aside: "comment" });
    }
    paint(0, end + 3, ASIDE);
    at = end + 3;
  }
  if (carry.fence) {
    const close = /^[ \t>]*(`{3,}|~{3,})[ \t]*$/.exec(line)?.[1];
    if (close && close[0] === carry.fence[0] && close.length >= carry.fence.length) {
      paint(0, line.length, SIGN);
      return done();
    }
    paint(0, line.length, CODE);
    return done({ fence: carry.fence });
  }
  if (carry.maths) {
    if (line.trimEnd().endsWith("$$")) {
      const end = line.trimEnd().length - 2;
      paint(0, end, CODE);
      paint(end, line.length, SIGN);
      return done();
    }
    paint(0, line.length, CODE);
    return done({ maths: true });
  }
  if (line.trim() === "") return done();

  // Quotes, bullets, numbers and boxes, in whatever order they are stacked.
  for (;;) {
    const rest = line.slice(at);
    if (RULE.test(rest)) break;
    const prefix = PREFIX.exec(rest);
    if (!prefix) break;
    const start = at + prefix[1].length;
    at = start + (prefix[2] ?? prefix[3] ?? prefix[4]).length;
    paint(start, at, SIGN);
    if (prefix[2]) continue;
    const task = TASK.exec(line.slice(at));
    if (task) {
      paint(at + task[1].length, at + task[0].length, SIGN);
      at += task[0].length;
      break;
    }
  }
  const rest = line.slice(at);

  if (DIVIDER.test(line) && (carry.text || carry.table || line.trimStart().startsWith("|"))) {
    paint(at, line.length, SIGN);
    return done({ table: true });
  }
  if (RULE.test(rest) || (carry.text && /^[ \t]*=+[ \t]*$/.test(rest))) {
    paint(at, line.length, SIGN);
    return done();
  }
  const heading = /^([ \t]*)(#{1,6})(?=[ \t]|$)/.exec(rest);
  if (heading) {
    const start = at + heading[1].length;
    paint(start, start + heading[2].length, SIGN);
    const tail = /[ \t]#+[ \t]*$/.exec(line.slice(start + heading[2].length));
    const end = tail ? start + heading[2].length + tail.index : line.length;
    paint(end, line.length, SIGN);
    inline(line, start + heading[2].length, end, paint);
    return done();
  }
  const fence = /^([ \t]*)(`{3,}|~{3,})(.*)$/.exec(rest);
  if (fence && !(fence[2][0] === "`" && fence[3].includes("`"))) {
    const start = at + fence[1].length;
    paint(start, start + fence[2].length, SIGN);
    paint(start + fence[2].length, line.length, ADDRESS);
    return done({ fence: fence[2] });
  }
  const maths = /^([ \t]*)\$\$(.*)$/.exec(rest);
  if (maths) {
    const start = at + maths[1].length;
    paint(start, start + 2, SIGN);
    paint(start + 2, line.length, CODE);
    const body = maths[2].trimEnd();
    if (!body.endsWith("$$")) return done({ maths: true });
    paint(start + 2 + body.length - 2, line.length, SIGN);
    return done();
  }
  const comment = /^[ \t]*<!--/.exec(rest);
  if (comment && !rest.includes("-->")) {
    paint(at, line.length, ASIDE);
    return done({ aside: "comment" });
  }
  const note = /^[ \t]*\[\^[^\]\s]+\]:/.exec(rest);
  if (note) {
    paint(at, at + note[0].length, SIGN);
    inline(line, at + note[0].length, line.length, paint);
    return done({ text: true });
  }
  if (/^[ \t]{0,3}\[[^\]]+\]:[ \t]*\S/.test(rest)) {
    paint(at, line.length, ADDRESS);
    return done();
  }

  const table = carry.table || rest.trimStart().startsWith("|") || (rest.includes("|") && DIVIDER.test(next));
  if (table) {
    let from = at;
    for (const pipe of [...pipes(line, at), line.length]) {
      inline(line, from, pipe, paint);
      paint(pipe, pipe + 1, SIGN);
      from = pipe + 1;
    }
    return done({ table: carry.table, text: !carry.table });
  }
  inline(line, at, line.length, paint);
  return done({ text: true });
}

/** The line that closes the front matter at the top of a document, or 0 when there is none. */
export function frontMatterEnd(lines: readonly string[]): number {
  if (!/^---[ \t]*$/.test(lines[0] ?? "")) return 0;
  let entries = 0;
  for (let i = 1; i < lines.length && i < 200; i++) {
    if (/^(?:---|\.\.\.)[ \t]*$/.test(lines[i])) return entries > 0 ? i : 0;
    if (/^[\p{L}_][\p{L}\p{N}_ .-]*:(?:\s|$)/u.test(lines[i])) entries++;
    // Anything that is neither an entry nor its continuation is ordinary text between two rules.
    else if (lines[i].trim() !== "" && !/^(?:[ \t]|-|#)/.test(lines[i])) return 0;
  }
  return 0;
}

/** What the first line of a document starts with. */
export const beginning = (lines: readonly string[]): Carry => (frontMatterEnd(lines) > 0 ? { ...begin, aside: "front" } : begin);

/** Reads the line at `index`. The first line of the front matter looks like its end, so it is read by itself. */
export function readAt(lines: readonly string[], index: number, carry: Carry): { pieces: Piece[]; carry: Carry } {
  const line = lines[index];
  if (index === 0 && carry.aside === "front") return { pieces: line ? [{ from: 0, to: line.length, kind: "aside" }] : [], carry };
  return readLine(line, carry, lines[index + 1]);
}

/** Signs that keep words apart: the lines between cells, and elements that do not belong to a line of text. */
const APART = /\||<\/?(?!(?:a|abbr|b|bdi|cite|code|del|dfn|em|font|i|ins|kbd|mark|q|s|samp|small|span|strike|strong|sub|sup|time|tt|u|var)\b)[a-z]/i;

/** The words of a line as they stand on the page, without signs, addresses and comments. */
export const wordsOn = (line: string, pieces: readonly Piece[], formulas = true): string =>
  pieces
    .map(({ from, to, kind }) => {
      if (kind === "text" || (kind === "code" && (formulas || line[from - 1] !== "$"))) return line.slice(from, to);
      return kind === "sign" && APART.test(line.slice(from, to)) ? " " : "";
    })
    .join("");

/** Reads a whole document. */
export function readSource(source: string): Piece[][] {
  const lines = source.split("\n");
  let carry = beginning(lines);
  return lines.map((_, index) => {
    const read = readAt(lines, index, carry);
    carry = read.carry;
    return read.pieces;
  });
}

/** A block whose lines are taken as they are, up to but not including `to`. */
export type Verbatim = { from: number; to: number; kind: "code" | "maths" | "front" };

export function verbatim(source: string): Verbatim[] {
  const lines = source.split("\n");
  const found: Verbatim[] = [];
  let carry = beginning(lines);
  let open: Verbatim | null = carry.aside === "front" ? { from: 0, to: 0, kind: "front" } : null;
  lines.forEach((line, index) => {
    const after = readAt(lines, index, carry).carry;
    const kind = after.fence ? "code" : after.maths ? "maths" : after.aside === "front" ? "front" : null;
    if (open && !kind) {
      found.push({ ...open, to: index + 1 });
      open = null;
    } else if (!open && kind) open = { from: index, to: index, kind };
    else if (!open && /^[ \t]*\$\$.*\S.*\$\$[ \t]*$/.test(line)) found.push({ from: index, to: index + 1, kind: "maths" });
    carry = after;
  });
  if (open) found.push({ ...(open as Verbatim), to: lines.length });
  return found;
}
