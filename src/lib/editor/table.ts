import { DIVIDER, pipes } from "../live/signs";
import type { Edit, EditorState } from "./commands";

/**
 * Tables, edited cell by cell. Every command reads the table around the caret into rows of texts,
 * changes those, and writes the whole table back with its columns lined up. That is one edit, so
 * one undo takes it back.
 */

export type Align = "" | "left" | "center" | "right";
export type Table = {
  from: number;
  to: number;
  /** Spaces or quote marks in front of every row. */
  indent: string;
  /** The heading row first. All rows have the same number of cells. */
  rows: string[][];
  align: Align[];
  /** The cell the caret is in. */
  row: number;
  column: number;
};

const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff00-\uff60\p{Extended_Pictographic}]/u;
const JOINS = /[\p{Mn}\p{Me}\u200b-\u200d\ufe00-\ufe0f]/u;
/** Longer cells are not used to line up the others: the row would no longer fit on a line. */
const WIDEST = 40;

/** Width in columns of a typewriter: Chinese and Japanese signs take two, accents none. */
export function columnsOf(text: string): number {
  let width = 0;
  for (const c of text) width += JOINS.test(c) ? 0 : WIDE.test(c) ? 2 : 1;
  return width;
}

function cellsOf(line: string): string[] {
  const text = line.trim();
  const cuts = pipes(text);
  const cells: string[] = [];
  let from = 0;
  for (const cut of cuts) {
    if (cut > 0) cells.push(text.slice(from, cut).trim());
    from = cut + 1;
  }
  if (from < text.length) cells.push(text.slice(from).trim());
  return cells;
}

const alignOf = (cell: string): Align => (/^:-*:$/.test(cell) ? "center" : cell.startsWith(":") ? "left" : cell.endsWith(":") ? "right" : "");
const isRow = (line: string) => line.trim() !== "" && pipes(line).length > 0;

/** True when the line is inside a fenced block, where a pipe is only a pipe. */
function inFence(lines: readonly string[], index: number): boolean {
  let fence = "";
  for (let i = 0; i < index; i++) {
    const found = /^[ \t>]*(`{3,}|~{3,})(.*)$/.exec(lines[i]);
    if (!found) continue;
    if (!fence) fence = found[1];
    else if (found[1][0] === fence[0] && found[1].length >= fence.length && found[2].trim() === "") fence = "";
  }
  return fence !== "";
}

/** The table the caret is in, or null. */
export function tableAt(value: string, caret: number): Table | null {
  const start = value.lastIndexOf("\n", caret - 1) + 1;
  const stop = value.indexOf("\n", caret);
  if (!isRow(value.slice(start, stop === -1 ? value.length : stop))) return null;

  const lines = value.split("\n");
  const at = value.slice(0, caret).split("\n").length - 1;
  let first = at;
  while (first > 0 && isRow(lines[first - 1])) first--;
  let last = at;
  while (last < lines.length - 1 && isRow(lines[last + 1])) last++;
  const divider = lines.findIndex((line, index) => index > first && index <= last && DIVIDER.test(line));
  if (divider === -1 || at < divider - 1 || inFence(lines, first)) return null;
  first = divider - 1;

  const indent = /^[ \t>]*/.exec(lines[first])?.[0] ?? "";
  const bare = (line: string) => line.slice(/^[ \t>]*/.exec(line)?.[0].length ?? 0);
  const align = cellsOf(bare(lines[divider])).map(alignOf);
  const rows = [cellsOf(bare(lines[first])), ...lines.slice(divider + 1, last + 1).map((line) => cellsOf(bare(line)))];
  const columns = Math.max(align.length, ...rows.map((row) => row.length));
  for (const row of rows) while (row.length < columns) row.push("");
  while (align.length < columns) align.push("");

  let from = 0;
  for (let i = 0; i < first; i++) from += lines[i].length + 1;
  let to = from;
  for (let i = first; i <= last; i++) to += lines[i].length + 1;
  to -= 1;

  // Pipes to the left of the caret say which cell it is in.
  const line = lines[at];
  const before = pipes(line).filter((pipe) => pipe < caret - start).length;
  const column = Math.min(columns - 1, Math.max(0, bare(line).startsWith("|") ? before - 1 : before));
  const row = at <= divider ? 0 : at - divider;
  return { from, to, indent, rows, align, row, column };
}

function padded(text: string, width: number, align: Align): string {
  const room = Math.max(0, width - columnsOf(text));
  if (align === "right") return " ".repeat(room) + text;
  if (align === "center") return " ".repeat(Math.floor(room / 2)) + text + " ".repeat(Math.ceil(room / 2));
  return text + " ".repeat(room);
}

/** The table as text, and where the cell (row, column) ended up in it. */
export function writeTable({ rows, align, indent }: Pick<Table, "rows" | "align" | "indent">, row = 0, column = 0): { text: string; from: number; to: number } {
  const widths = align.map((_, c) => Math.max(3, ...rows.map((cells) => columnsOf(cells[c])).filter((width) => width <= WIDEST)));
  let text = "";
  let from = 0;
  let to = 0;
  rows.forEach((cells, r) => {
    if (r > 0) text += "\n";
    text += `${indent}|`;
    cells.forEach((cell, c) => {
      const shown = padded(cell, widths[c], align[c]);
      if (r === row && c === column) {
        from = text.length + 1 + (cell ? shown.indexOf(cell) : 0);
        to = from + cell.length;
      }
      text += ` ${shown} |`;
    });
    if (r === 0) {
      const dashes = widths.map((width, c) => {
        const side = align[c];
        const line = "-".repeat(width - (side === "center" ? 2 : side ? 1 : 0));
        return side === "center" ? `:${line}:` : side === "left" ? `:${line}` : side === "right" ? `${line}:` : line;
      });
      text += `\n${indent}| ${dashes.join(" | ")} |`;
    }
  });
  return { text, from, to };
}

function rewrite(table: Table, row: number, column: number): Edit {
  const written = writeTable(table, row, column);
  return { from: table.from, to: table.to, insert: written.text, selStart: table.from + written.from, selEnd: table.from + written.to };
}

const blank = (table: Table) => table.align.map(() => "");
const swap = <T>(list: T[], a: number, b: number) => {
  [list[a], list[b]] = [list[b], list[a]];
};
type Command = (state: EditorState) => Edit | null;
const within =
  (change: (table: Table) => Edit | null): Command =>
  (state) => {
    const table = tableAt(state.value, state.start);
    return table && change(table);
  };

/** Tab and Shift+Tab. Tab in the last cell starts a new row; Shift+Tab in the first cell stays. */
export const stepCell = (back: boolean): Command =>
  within((table) => {
    const columns = table.align.length;
    let index = table.row * columns + table.column + (back ? -1 : 1);
    if (index < 0) index = 0;
    const row = Math.floor(index / columns);
    if (row >= table.rows.length) table.rows.push(blank(table));
    return rewrite(table, row, index % columns);
  });

/** Enter: the same column one row down. On an empty last row it removes that row and leaves the table. */
export const stepRow: Command = within((table) => {
  const last = table.rows.length - 1;
  if (table.row === last && last > 0 && table.rows[last].every((cell) => cell === "")) {
    table.rows.pop();
    const { text } = writeTable(table);
    const insert = `${text}\n\n`;
    const end = table.from + insert.length;
    return { from: table.from, to: table.to, insert, selStart: end, selEnd: end };
  }
  if (table.row === last) table.rows.push(blank(table));
  return rewrite(table, table.row + 1, table.column);
});

export const tidyTable: Command = within((table) => rewrite(table, table.row, table.column));

export const addRow: Command = within((table) => {
  table.rows.splice(table.row + 1, 0, blank(table));
  return rewrite(table, table.row + 1, table.column);
});

/** The heading row stays: a table without one is not a table in Markdown. */
export const removeRow: Command = within((table) => {
  if (table.row === 0) return null;
  table.rows.splice(table.row, 1);
  return rewrite(table, Math.min(table.row, table.rows.length - 1), table.column);
});

export const addColumn: Command = within((table) => {
  for (const row of table.rows) row.splice(table.column + 1, 0, "");
  table.align.splice(table.column + 1, 0, "");
  return rewrite(table, table.row, table.column + 1);
});

export const removeColumn: Command = within((table) => {
  if (table.align.length === 1) return null;
  for (const row of table.rows) row.splice(table.column, 1);
  table.align.splice(table.column, 1);
  return rewrite(table, table.row, Math.min(table.column, table.align.length - 1));
});

export const alignColumn = (align: Align): Command =>
  within((table) => {
    table.align[table.column] = table.align[table.column] === align ? "" : align;
    return rewrite(table, table.row, table.column);
  });

export const moveRow = (up: boolean): Command =>
  within((table) => {
    const to = table.row + (up ? -1 : 1);
    // The heading row has its own place.
    if (table.row === 0 || to < 1 || to >= table.rows.length) return null;
    swap(table.rows, table.row, to);
    return rewrite(table, to, table.column);
  });

export const moveColumn = (back: boolean): Command =>
  within((table) => {
    const to = table.column + (back ? -1 : 1);
    if (to < 0 || to >= table.align.length) return null;
    for (const row of table.rows) swap(row, table.column, to);
    swap(table.align, table.column, to);
    return rewrite(table, table.row, to);
  });
