import { t } from "@/i18n";

/**
 * Editing commands for the source editor. Each command is a pure function from the current text
 * and selection to a single replacement, which keeps them easy to reason about and lets the
 * editor count each as one step to undo.
 */

export type EditorState = { value: string; start: number; end: number };

/** Replace `value[from, to)` with `insert`, then select `[selStart, selEnd)`. */
export type Edit = { from: number; to: number; insert: string; selStart: number; selEnd: number };

export type ListKind = "bullet" | "ordered" | "task";

const LIST_RE = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(\[[ xX]\]\s+)?/;
const ORDERED_RE = /^(\s*)(\d{1,9})([.)])(\s+)/;
const QUOTE_RE = /^(\s*)((?:>\s?)+)/;
const HEADING_RE = /^(\s{0,3})(#{1,6})(?:\s+|$)/;

function lineStartAt(value: string, pos: number): number {
  return value.lastIndexOf("\n", pos - 1) + 1;
}

function lineEndAt(value: string, pos: number): number {
  const index = value.indexOf("\n", pos);
  return index === -1 ? value.length : index;
}

/** The full lines touched by the selection. A selection ending at the start of a line does not include that line. */
function selectedLines(state: EditorState): { from: number; to: number; lines: string[] } {
  const { value, start } = state;
  let end = state.end;
  if (end > start && value[end - 1] === "\n") end -= 1;
  const from = lineStartAt(value, start);
  const to = lineEndAt(value, end);
  return { from, to, lines: value.slice(from, to).split("\n") };
}

function replaceLines(state: EditorState, from: number, to: number, oldLines: string[], newLines: string[]): Edit {
  const insert = newLines.join("\n");
  if (state.start === state.end) {
    // Keep the caret at the same place in the text of its line.
    const column = state.start - from;
    const delta = newLines[0].length - oldLines[0].length;
    const caret = from + Math.max(0, Math.min(newLines[0].length, column + delta));
    return { from, to, insert, selStart: caret, selEnd: caret };
  }
  return { from, to, insert, selStart: from, selEnd: from + insert.length };
}

function run(value: string, pos: number, char: string, direction: -1 | 1): number {
  let count = 0;
  let i = direction === -1 ? pos - 1 : pos;
  while (i >= 0 && i < value.length && value[i] === char) {
    count++;
    i += direction;
  }
  return count;
}

/** Everything in front of the words of a line: quote marks, bullets, numbers, boxes, hashes. */
const LEAD_RE = /^\s*(?:(?:>|[-*+]|\d{1,9}[.)]|#{1,6}|\[[ xX]\])\s+)*/;

/** An inline marker does not reach over the end of a paragraph, so each line gets its own pair. */
function toggleWrapLines({ value, start, end }: EditorState, marker: string): Edit {
  const lines = value.slice(start, end).split("\n");
  const inner = lines.map((line, index) => {
    // The first line may have been taken from its middle, where there is nothing to step over.
    const lead = index > 0 || start === 0 || value[start - 1] === "\n" ? (LEAD_RE.exec(line)?.[0].length ?? 0) : (/^\s*/.exec(line)?.[0].length ?? 0);
    const tail = /\s*$/.exec(line.slice(lead))?.[0].length ?? 0;
    return { lead: line.slice(0, lead), words: line.slice(lead, line.length - tail), tail: line.slice(line.length - tail) };
  });
  const filled = inner.filter(({ words }) => words !== "");
  const isWrapped = (words: string) => words.length > 2 * marker.length && words.startsWith(marker) && words.endsWith(marker);
  const all = filled.length > 0 && filled.every(({ words }) => isWrapped(words));
  const insert = inner
    .map(({ lead, words, tail }) => {
      if (words === "") return lead + tail;
      if (all) return lead + words.slice(marker.length, words.length - marker.length) + tail;
      return lead + (isWrapped(words) ? words : marker + words + marker) + tail;
    })
    .join("\n");
  return { from: start, to: end, insert, selStart: start, selEnd: start + insert.length };
}

/** Wraps the selection in an inline marker such as `**`, or removes the marker if it is already there. */
export function toggleWrap(state: EditorState, marker: string): Edit {
  const { value } = state;
  let { start, end } = state;
  const m = marker.length;

  // Leave surrounding whitespace outside the markers: "** word**" does not render.
  while (start < end && /\s/.test(value[start])) start++;
  while (end > start && /\s/.test(value[end - 1])) end--;
  const selected = value.slice(start, end);
  if (selected.includes("\n")) return marker === "`" ? insertCodeBlock({ value, start, end }) : toggleWrapLines({ value, start, end }, marker);

  if (selected.length >= 2 * m + 1 && selected.startsWith(marker) && selected.endsWith(marker) && !(marker === "*" && selected.startsWith("**") && !selected.startsWith("***"))) {
    const inner = selected.slice(m, selected.length - m);
    return { from: start, to: end, insert: inner, selStart: start, selEnd: start + inner.length };
  }

  let wrapped: boolean;
  if (marker === "*" || marker === "**") {
    // `*` and `**` share a character, so count the run of stars on each side.
    const stars = Math.min(run(value, start, "*", -1), run(value, end, "*", 1));
    wrapped = marker === "*" ? stars === 1 || stars >= 3 : stars >= 2;
  } else {
    wrapped = value.slice(start - m, start) === marker && value.slice(end, end + m) === marker;
  }
  if (wrapped) {
    return { from: start - m, to: end + m, insert: selected, selStart: start - m, selEnd: end - m };
  }
  return { from: start, to: end, insert: marker + selected + marker, selStart: start + m, selEnd: end + m };
}

/** Turns the selected lines into a list of the given kind, or back into plain lines. */
export function toggleList(state: EditorState, kind: ListKind): Edit {
  const { from, to, lines } = selectedLines(state);
  const kindOf = (line: string): ListKind | null => {
    const match = LIST_RE.exec(line);
    if (!match) return null;
    if (match[4]) return "task";
    return /\d/.test(match[2]) ? "ordered" : "bullet";
  };
  const content = lines.filter((line) => line.trim() !== "");
  const allSame = content.length > 0 && content.every((line) => kindOf(line) === kind);
  let number = 0;
  const next = lines.map((line) => {
    if (line.trim() === "" && lines.length > 1) return line;
    const match = LIST_RE.exec(line);
    const indent = match ? match[1] : (/^\s*/.exec(line)?.[0] ?? "");
    const rest = match ? line.slice(match[0].length) : line.slice(indent.length);
    if (allSame) return indent + rest;
    number += 1;
    const marker = kind === "ordered" ? `${number}. ` : kind === "task" ? "- [ ] " : "- ";
    return indent + marker + rest;
  });
  return replaceLines(state, from, to, lines, next);
}

export function toggleQuote(state: EditorState): Edit {
  const { from, to, lines } = selectedLines(state);
  const content = lines.filter((line) => line.trim() !== "");
  const allQuoted = content.length > 0 && content.every((line) => QUOTE_RE.test(line));
  const next = lines.map((line) => (allQuoted ? line.replace(/^(\s*)>\s?/, "$1") : `> ${line}`));
  return replaceLines(state, from, to, lines, next);
}

/** Sets the heading level of the selected lines. Applying the level a line already has removes it. */
export function setHeading(state: EditorState, level: number): Edit {
  const { from, to, lines } = selectedLines(state);
  const content = lines.filter((line) => line.trim() !== "");
  const allSame = content.length > 0 && content.every((line) => HEADING_RE.exec(line)?.[2].length === level);
  const next = lines.map((line) => {
    if (line.trim() === "" && lines.length > 1) return line;
    const match = HEADING_RE.exec(line);
    const rest = match ? line.slice(match[0].length) : line.trimStart();
    return allSame ? rest : `${"#".repeat(level)} ${rest}`;
  });
  return replaceLines(state, from, to, lines, next);
}

export function insertLink(state: EditorState): Edit {
  const { value, start, end } = state;
  const selected = value.slice(start, end);
  if (/^(?:https?:\/\/|www\.)\S+$/i.test(selected)) {
    // www.example.com without a scheme would be a link relative to the page.
    const insert = `[](${/^www\./i.test(selected) ? `https://${selected}` : selected})`;
    return { from: start, to: end, insert, selStart: start + 1, selEnd: start + 1 };
  }
  if (selected) {
    const insert = `[${selected}](https://)`;
    const urlStart = start + selected.length + 3;
    return { from: start, to: end, insert, selStart: urlStart, selEnd: urlStart + 8 };
  }
  const label = t("link text");
  return { from: start, to: end, insert: `[${label}](https://)`, selStart: start + 1, selEnd: start + 1 + label.length };
}

/**
 * Inserts `text` as a block of its own, adding the blank lines Markdown needs around it.
 * `select` is an optional range inside `text` to select afterwards.
 */
export function insertBlock(state: EditorState, text: string, select?: [number, number]): Edit {
  const { value, start, end } = state;
  const before = value.slice(0, start);
  const after = value.slice(end);
  const prefix = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const suffix = after === "" ? "\n" : after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  const base = start + prefix.length;
  const insert = prefix + text + suffix;
  const selStart = select ? base + select[0] : base + text.length;
  const selEnd = select ? base + select[1] : selStart;
  return { from: start, to: end, insert, selStart, selEnd };
}

export function insertCodeBlock(state: EditorState): Edit {
  const selected = state.value.slice(state.start, state.end);
  if (selected) {
    const fence = /^```/m.test(selected) ? "````" : "```";
    // Leave the caret after the opening fence, ready for a language name.
    return insertBlock(state, `${fence}\n${selected.replace(/\n$/, "")}\n${fence}`, [fence.length, fence.length]);
  }
  return insertBlock(state, "```\n\n```", [4, 4]);
}

export function insertTable(state: EditorState, rows = 2, columns = 3): Edit {
  const header = Array.from({ length: columns }, (_, i) => t("Column {number}", { number: i + 1 }));
  const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
  const text = [
    line(header),
    line(header.map((h) => "-".repeat(Math.max(3, h.length)))),
    ...Array.from({ length: rows }, () => line(header.map((h) => " ".repeat(h.length)))),
  ].join("\n");
  return insertBlock(state, text, [2, 2 + header[0].length]);
}

/**
 * The numbers of a list below a new item, counted on. Returns the text up to the last number that
 * had to change, or "" when the list goes on without one.
 */
function countOn(value: string, from: number, indent: string, next: number): string {
  const lines = value.slice(from).split("\n");
  let number = next;
  let kept = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "") {
      // One empty line may stand between two items; two end the list.
      if ((lines[i + 1] ?? "").trim() === "") break;
      continue;
    }
    const item = ORDERED_RE.exec(line);
    if (item && item[1].length === indent.length) {
      lines[i] = `${item[1]}${number}${item[3]}${item[4]}${line.slice(item[0].length)}`;
      number++;
      kept = i + 1;
      continue;
    }
    // Deeper lines belong to the item above; anything else is no longer this list.
    if (indentOf(line) <= indent.length) break;
  }
  return lines.slice(0, kept).join("\n");
}

/** Lets the numbers below an edit of one whole line go on from `next`, as part of the same edit. */
function follow(value: string, edit: Edit, indent: string, next: number): Edit {
  if (edit.to >= value.length) return edit;
  const counted = countOn(value, edit.to + 1, indent, next);
  if (!counted) return edit;
  const covered = value.slice(edit.to + 1).split("\n").slice(0, counted.split("\n").length).join("\n");
  if (covered === counted) return edit;
  return { ...edit, to: edit.to + 1 + covered.length, insert: `${edit.insert}\n${counted}` };
}

/**
 * Enter inside a list or quote starts the next item. On an empty item it moves out by one level,
 * and out of the list from the outermost one. Returns null when the browser's normal behaviour is
 * what is wanted.
 */
export function continueOnEnter(state: EditorState): Edit | null {
  const { value, start, end } = state;
  if (start !== end) return null;
  const from = lineStartAt(value, start);
  const to = lineEndAt(value, start);
  const line = value.slice(from, to);
  const column = start - from;

  const list = LIST_RE.exec(line);
  if (list && column >= list[0].length) {
    const [, indent, marker, , task] = list;
    if (line.slice(list[0].length).trim() === "") {
      if (indent.length > 0) return indentOnTab(state, true);
      return { from, to, insert: "", selStart: from, selEnd: from };
    }
    const number = /^(\d+)([.)])$/.exec(marker);
    const box = task ? "[ ] " : "";
    if (!number) {
      const insert = `\n${indent}${marker} ${box}`;
      return { from: start, to: start, insert, selStart: start + insert.length, selEnd: start + insert.length };
    }
    // Some people number every item 1 and let the page count. That stays as it is.
    const below = value.slice(to + 1);
    const sibling = below.split("\n").find((next) => next.trim() !== "" && indentOf(next) <= indent.length);
    const lazy = Number(ORDERED_RE.exec(sibling ?? "")?.[2]) === Number(number[1]);
    const next = lazy ? Number(number[1]) : Number(number[1]) + 1;
    const head = `\n${indent}${next}${number[2]} ${box}`;
    const caret = start + head.length;
    const plain: Edit = { from: start, to: start, insert: head, selStart: caret, selEnd: caret };
    if (lazy) return plain;
    const counted = follow(value, { ...plain, to, insert: head + value.slice(start, to) }, indent, next + 1);
    return counted.to > to ? counted : plain;
  }

  const quote = QUOTE_RE.exec(line);
  if (quote && column >= quote[0].length) {
    if (line.slice(quote[0].length).trim() === "") {
      return { from, to, insert: "", selStart: from, selEnd: from };
    }
    const insert = `\n${quote[1]}${quote[2].replace(/>\s?/g, "> ")}`;
    return { from: start, to: start, insert, selStart: start + insert.length, selEnd: start + insert.length };
  }

  const indent = /^[ \t]+/.exec(line)?.[0];
  if (indent && column >= indent.length) {
    const insert = `\n${indent}`;
    return { from: start, to: start, insert, selStart: start + insert.length, selEnd: start + insert.length };
  }
  return null;
}

function indentOf(line: string): number {
  return /^ */.exec(line)?.[0].length ?? 0;
}

/**
 * Tab and Shift+Tab. Inside lists and across several lines they change the indentation; a list
 * item is indented by the width of the marker above it so that it nests correctly.
 */
export function indentOnTab(state: EditorState, outdent: boolean): Edit {
  const { value, start, end } = state;
  const { from, to, lines } = selectedLines(state);
  const multiline = lines.length > 1;
  const inList = LIST_RE.test(lines[0]);

  if (!outdent && !multiline && !(inList && start === end)) {
    return { from: start, to: end, insert: "  ", selStart: start + 2, selEnd: start + 2 };
  }

  const above = value.slice(0, Math.max(0, from - 1)).split("\n");
  const firstIndent = indentOf(lines[0]);
  let unit = 2;
  let outdentTo = Math.max(0, firstIndent - 2);
  for (let i = above.length - 1; i >= 0 && above.length - i < 200; i--) {
    const line = above[i];
    if (line.trim() === "") continue;
    const match = LIST_RE.exec(line);
    const indent = indentOf(line);
    if (!outdent) {
      // Lines indented further belong to the item above: keep looking for the item itself.
      if (indent > firstIndent) continue;
      if (match) unit = match[2].length + 1;
      break;
    }
    if (indent < firstIndent) {
      outdentTo = indent;
      break;
    }
    if (!match) break;
  }

  const remove = Math.max(0, firstIndent - outdentTo);
  const next = lines.map((line) => {
    if (!outdent) return line.trim() === "" && multiline ? line : " ".repeat(unit) + line;
    if (line.startsWith("\t")) return line.slice(1);
    return line.slice(Math.min(indentOf(line), remove || 2));
  });

  // A numbered item starts a new list at its new level: it becomes "1." when nested (Markdown
  // only lets a nested list begin with 1) and follows on from its new sibling when moved back.
  const ordered = multiline ? null : ORDERED_RE.exec(next[0]);
  if (ordered) {
    let number = outdent ? Number(ordered[2]) : 1;
    {
      const target = ordered[1].length;
      for (let i = above.length - 1; i >= 0 && above.length - i < 200; i--) {
        if (above[i].trim() === "") continue;
        const indent = indentOf(above[i]);
        if (indent > target) continue;
        const sibling = indent === target ? ORDERED_RE.exec(above[i]) : null;
        if (sibling) number = Number(sibling[2]) + 1;
        break;
      }
    }
    next[0] = `${ordered[1]}${number}${ordered[3]}${ordered[4]}${next[0].slice(ordered[0].length)}`;
  }
  const insert = next.join("\n");
  const firstDelta = next[0].length - lines[0].length;
  const totalDelta = insert.length - (to - from);
  const selStart = Math.max(from, start + firstDelta);
  const selEnd = start === end ? selStart : Math.max(selStart, end + totalDelta);
  const edit: Edit = { from, to, insert, selStart, selEnd };
  const was = multiline ? null : ORDERED_RE.exec(lines[0]);
  const is = multiline ? null : ORDERED_RE.exec(insert);
  if (!was || !is || was[1].length === is[1].length) return edit;
  return is[1].length > was[1].length ? follow(value, edit, was[1], Number(was[2])) : follow(value, edit, is[1], Number(is[2]) + 1);
}

/** Moves the selected lines past the line above or below them. */
export function moveLines(state: EditorState, up: boolean): Edit | null {
  const { value, start, end } = state;
  const { from, to } = selectedLines(state);
  const block = value.slice(from, to);
  if (up) {
    if (from === 0) return null;
    const above = lineStartAt(value, from - 1);
    const line = value.slice(above, from - 1);
    const shift = line.length + 1;
    return { from: above, to, insert: `${block}\n${line}`, selStart: start - shift, selEnd: end - shift };
  }
  if (to >= value.length) return null;
  const below = lineEndAt(value, to + 1);
  const line = value.slice(to + 1, below);
  const shift = line.length + 1;
  return { from, to: below, insert: `${line}\n${block}`, selStart: start + shift, selEnd: Math.min(end, to) + shift };
}

/** Puts a footnote mark at the caret and its text at the end of the document, ready to be written. */
export function insertFootnote({ value, start, end }: EditorState): Edit {
  const taken = new Set([...value.matchAll(/\[\^([^\]\s]+)\]/g)].map((match) => match[1]));
  let number = 1;
  while (taken.has(String(number))) number++;
  const mark = `[^${number}]`;
  const rest = value.slice(end).replace(/\s+$/, "");
  // Notes stand together: a new one directly follows the last one.
  const last = `${value.slice(0, start)}${rest}`.split("\n").at(-1) ?? "";
  const insert = `${mark}${rest}${/^\[\^[^\]\s]+\]:/.test(last) ? "\n" : "\n\n"}${mark}: `;
  const caret = start + insert.length;
  return { from: start, to: value.length, insert, selStart: caret, selEnd: caret };
}

/** The smallest single replacement that turns `before` into `after`. */
export function smallestEdit(before: string, after: string): Edit {
  let prefix = 0;
  const max = Math.min(before.length, after.length);
  while (prefix < max && before.charCodeAt(prefix) === after.charCodeAt(prefix)) prefix++;
  let suffix = 0;
  while (suffix < max - prefix && before.charCodeAt(before.length - 1 - suffix) === after.charCodeAt(after.length - 1 - suffix)) suffix++;
  // Never cut a pair of code units that make up one character, such as an emoji.
  if (prefix > 0 && /[\ud800-\udbff]/.test(before[prefix - 1])) prefix--;
  if (suffix > 0 && /[\udc00-\udfff]/.test(before[before.length - suffix])) suffix--;
  const insert = after.slice(prefix, after.length - suffix);
  return { from: prefix, to: before.length - suffix, insert, selStart: prefix + insert.length, selEnd: prefix + insert.length };
}

/** Ticks or unticks the task-list item on the given (zero-based) source line. */
export function toggleTaskAtLine(value: string, line: number): Edit | null {
  let from = 0;
  for (let i = 0; i < line; i++) {
    const index = value.indexOf("\n", from);
    if (index === -1) return null;
    from = index + 1;
  }
  const to = lineEndAt(value, from);
  const match = /^((?:\s*>)*\s*(?:[-*+]|\d{1,9}[.)])\s+\[)([ xX])\]/.exec(value.slice(from, to));
  if (!match) return null;
  const at = from + match[1].length;
  return { from: at, to: at + 1, insert: match[2] === " " ? "x" : " ", selStart: at + 1, selEnd: at + 1 };
}

/** The character offset at which a (zero-based) line starts. */
export function offsetOfLine(value: string, line: number): number {
  let offset = 0;
  for (let i = 0; i < line; i++) {
    const index = value.indexOf("\n", offset);
    if (index === -1) return value.length;
    offset = index + 1;
  }
  return offset;
}

/** Longer texts are put in at once. The other way, browsers set them line by line, and that can take seconds. */
const MUCH = 2000;

/**
 * Applies an edit to a textarea. Where the focus is, `execCommand` does it the way a key would: a
 * word that a phone is still putting together is finished first, and the marks of the spelling
 * check stay. Everywhere else the text is set directly.
 */
export function applyEdit(textarea: HTMLTextAreaElement, { from, to, insert, selStart, selEnd }: Edit): void {
  textarea.setSelectionRange(from, to);
  let done = from === to && insert === "";
  if (!done && insert.length < MUCH && document.activeElement === textarea) {
    try {
      done = insert === "" ? document.execCommand("delete") : document.execCommand("insertText", false, insert);
    } catch {
      done = false;
    }
  }
  if (!done) {
    textarea.setRangeText(insert, from, to, "end");
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  }
  textarea.setSelectionRange(selStart, selEnd);
}
