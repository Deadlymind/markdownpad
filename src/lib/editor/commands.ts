import { t } from "@/i18n";

/**
 * Editing commands for the source editor. Each command is a pure function from the current text
 * and selection to a single replacement, which keeps them easy to reason about and lets the
 * editor apply them through the browser's own undo stack.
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

/** Wraps the selection in an inline marker such as `**`, or removes the marker if it is already there. */
export function toggleWrap(state: EditorState, marker: string): Edit {
  const { value } = state;
  let { start, end } = state;
  const m = marker.length;

  // Leave surrounding whitespace outside the markers: "** word**" does not render.
  while (start < end && /\s/.test(value[start])) start++;
  while (end > start && /\s/.test(value[end - 1])) end--;
  const selected = value.slice(start, end);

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
 * Enter inside a list or quote starts the next item; Enter on an empty item ends the list.
 * Returns null when the browser's normal behaviour is what is wanted.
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
    if (line.slice(list[0].length).trim() === "") {
      return { from, to, insert: "", selStart: from, selEnd: from };
    }
    const [, indent, marker, , task] = list;
    const number = /^(\d+)([.)])$/.exec(marker);
    const nextMarker = number ? `${Number(number[1]) + 1}${number[2]}` : marker;
    const insert = `\n${indent}${nextMarker} ${task ? "[ ] " : ""}`;
    return { from: start, to: start, insert, selStart: start + insert.length, selEnd: start + insert.length };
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
  return { from, to, insert, selStart, selEnd };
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

/**
 * Applies an edit to a textarea through `execCommand`, which records it in the browser's undo
 * history. If that is unavailable the text is set directly.
 */
export function applyEdit(textarea: HTMLTextAreaElement, edit: Edit): void {
  textarea.focus({ preventScroll: true });
  textarea.setSelectionRange(edit.from, edit.to);
  let done = false;
  // execCommand acts on whatever has focus. If the editor could not take focus (it is hidden in
  // preview-only mode), the text is set directly instead.
  if (document.activeElement === textarea) {
    try {
      if (edit.insert === "") done = edit.from === edit.to ? true : document.execCommand("delete");
      else done = document.execCommand("insertText", false, edit.insert);
    } catch {
      done = false;
    }
  }
  if (!done) {
    textarea.setRangeText(edit.insert, edit.from, edit.to, "end");
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  }
  textarea.setSelectionRange(edit.selStart, edit.selEnd);
}
