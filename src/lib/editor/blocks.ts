import { locale, t } from "@/i18n";
import { find } from "@/kit/search";
import { verbatim } from "@/lib/live/signs";
import { type Edit, type EditorState, insertBlock, insertCodeBlock, insertFootnote, insertTable, setHeading, smallestEdit, toggleList, toggleQuote } from "./commands";

/** Everything that can be put into a document, for the list that opens on a slash and for the Insert menu. */

export type Block = {
  id: string;
  /** How it is typed. */
  sign: string;
  title: string;
  /** Other words people may look for it by. */
  also?: string;
  /** It stands on a line of its own, so the bullet or the quote mark in front of the slash goes. */
  alone?: boolean;
  /** Absent for the two that need more than the text: a picture and the table of contents. */
  make?: (state: EditorState) => Edit;
};

const today = () => new Intl.DateTimeFormat(locale(), { dateStyle: "long" }).format(new Date());

const insertText =
  (write: () => string) =>
  ({ start, end }: EditorState): Edit => {
    const insert = write();
    return { from: start, to: end, insert, selStart: start + insert.length, selEnd: start + insert.length };
  };

function insertDiagram(state: EditorState): Edit {
  const first = t("Start here");
  const head = "```mermaid\nflowchart LR\n  A[";
  return insertBlock(state, `${head}${first}] --> B[${t("Go on")}]\n\`\`\``, [head.length, head.length + first.length]);
}

export const blocks: readonly Block[] = [
  { id: "h1", sign: "#", title: "Heading 1", also: "title", alone: true, make: (state) => setHeading(state, 1) },
  { id: "h2", sign: "##", title: "Heading 2", also: "section", alone: true, make: (state) => setHeading(state, 2) },
  { id: "h3", sign: "###", title: "Heading 3", also: "section", alone: true, make: (state) => setHeading(state, 3) },
  { id: "bullet", sign: "-", title: "Bulleted list", also: "points unordered", make: (state) => toggleList(state, "bullet") },
  { id: "ordered", sign: "1.", title: "Numbered list", also: "ordered steps", make: (state) => toggleList(state, "ordered") },
  { id: "task", sign: "[ ]", title: "Task list", also: "todo to-do checkbox tick", make: (state) => toggleList(state, "task") },
  { id: "table", sign: "| |", title: "Table", also: "grid columns rows", alone: true, make: (state) => insertTable(state) },
  { id: "quote", sign: ">", title: "Quote", also: "citation blockquote", make: toggleQuote },
  { id: "code", sign: "```", title: "Code block", also: "program fence", alone: true, make: insertCodeBlock },
  { id: "image", sign: "![]", title: "Image", also: "picture photo screenshot" },
  { id: "formula", sign: "$$", title: "Formula", also: "maths latex equation katex", alone: true, make: (state) => insertBlock(state, "$$\n\n$$", [3, 3]) },
  { id: "diagram", sign: "A-->B", title: "Diagram", also: "mermaid flowchart chart", alone: true, make: insertDiagram },
  { id: "slide", sign: "---", title: "New slide", also: "presentation page break deck", alone: true, make: (state) => insertBlock(state, "---\n\n## ") },
  { id: "rule", sign: "---", title: "Horizontal rule", also: "divider line separator", alone: true, make: (state) => insertBlock(state, "---") },
  { id: "note", sign: "[^1]", title: "Footnote", also: "reference", make: insertFootnote },
  { id: "toc", sign: "[](#)", title: "Table of contents", also: "toc overview", alone: true },
  { id: "date", sign: "2026", title: "Today’s date", also: "day time now", make: insertText(today) },
];

export const blockOf = (id: string): Block => {
  const block = blocks.find((one) => one.id === id);
  if (!block) throw new Error(`There is no block called ${id}`);
  return block;
};

/** Blocks for a word typed after the slash, in the language of the page or in English. */
export const findBlocks = (query: string): Block[] => find(blocks, query, (block) => [t(block.title), block.title, block.also, block.sign]);

export type Slash = { from: number; to: number; query: string };

/** A slash where a line starts, after the marks of lists and quotes, and the word written behind it. */
const OPENS = /^((?:[ \t]*(?:>|(?:[-*+]|\d{1,9}[.)])(?: \[[ xX]\])?))*[ \t]*)\/((?:[\p{L}\p{N}][\p{L}\p{N}\p{M} -]{0,23})?)$/u;

/** The slash command being written in front of the caret, or null. */
export function slashAt(value: string, caret: number): Slash | null {
  const line = value.lastIndexOf("\n", caret - 1) + 1;
  const found = OPENS.exec(value.slice(line, caret));
  if (!found) return null;
  // In a program, a slash is a slash.
  const row = value.slice(0, line).split("\n").length - 1;
  if (verbatim(value).some(({ from, to }) => row >= from && row < to)) return null;
  return { from: line + found[1].length, to: caret, query: found[2] };
}

/** Takes the slash command out and puts the block in its place, as one edit. */
export function choose({ value }: EditorState, slash: Slash, make: (state: EditorState) => Edit, alone = false): Edit {
  const at = alone ? value.lastIndexOf("\n", slash.from - 1) + 1 : slash.from;
  const bare = value.slice(0, at) + value.slice(slash.to);
  const edit = make({ value: bare, start: at, end: at });
  const after = bare.slice(0, edit.from) + edit.insert + bare.slice(edit.to);
  return { ...smallestEdit(value, after), selStart: edit.selStart, selEnd: edit.selEnd };
}
