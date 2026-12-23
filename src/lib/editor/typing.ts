import { continueOnEnter, type Edit, type EditorState, indentOnTab, insertLink, moveLines, setHeading, toggleList, toggleQuote, toggleWrap } from "./commands";
import type { Suggestions } from "./suggestions";
import { moveRow, stepCell, stepRow, tableAt } from "./table";
import type { Writer } from "./writer";

type Command = (state: EditorState) => Edit | null;
type Key = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">;

const letters: Record<string, Command> = {
  b: (state) => toggleWrap(state, "**"),
  i: (state) => toggleWrap(state, "*"),
  e: (state) => toggleWrap(state, "`"),
  k: insertLink,
};
/** With Shift, a digit types another sign on every keyboard, so these go by the place of the key. */
const shifted: Record<string, Command> = {
  KeyX: (state) => toggleWrap(state, "~~"),
  Digit7: (state) => toggleList(state, "ordered"),
  Digit8: (state) => toggleList(state, "bullet"),
  Digit9: (state) => toggleList(state, "task"),
  Period: toggleQuote,
};

/** Rows of a table stay below its heading; other lines go where they are sent. */
const moveUp: Command = (state) => (tableAt(state.value, state.start) ? moveRow(true)(state) : moveLines(state, true));
const moveDown: Command = (state) => (tableAt(state.value, state.start) ? moveRow(false)(state) : moveLines(state, false));

/** The command behind a combination of keys while writing, or null when there is none. */
export function shortcut({ key, code, ctrlKey, metaKey, shiftKey, altKey }: Key): Command | null {
  const mod = ctrlKey || metaKey;
  if (altKey && !mod && !shiftKey) return key === "ArrowUp" ? moveUp : key === "ArrowDown" ? moveDown : null;
  if (!mod) return null;
  if (altKey) {
    const level = shiftKey ? null : /^Digit([1-6])$/.exec(code);
    return level ? (state) => setHeading(state, Number(level[1])) : null;
  }
  return (shiftKey ? (key.toLowerCase() === "x" ? shifted.KeyX : shifted[code]) : letters[key.toLowerCase()]) ?? null;
}

/** Tab goes to the next cell of a table, and indents everywhere else. */
export const tab =
  (back: boolean): Command =>
  (state) =>
    stepCell(back)(state) ?? indentOnTab(state, back);

/** Enter goes down a row in a table, and starts the next item of a list. */
export const enter: Command = (state) => {
  const { value, start, end } = state;
  // In front of a row it makes room above the table, like anywhere else.
  const inCell = start > 0 && value[start - 1] !== "\n" && !value.slice(start, end).includes("\n");
  return (inCell ? stepRow(state) : null) ?? continueOnEnter(state);
};

const ADDRESS = /^(?:https?:\/\/|mailto:)[^\s<>]+$/i;

/** An address pasted over words makes them a link. */
export function linkOver({ value, start, end }: EditorState, pasted: string): Edit | null {
  const words = value.slice(start, end);
  const address = pasted.trim();
  if (!words.trim() || /[\n[\]]/.test(words) || ADDRESS.test(words.trim()) || !ADDRESS.test(address)) return null;
  const insert = `[${words}](${/[()]/.test(address) ? `<${address}>` : address})`;
  return { from: start, to: end, insert, selStart: start + insert.length, selEnd: start + insert.length };
}

/** Elements that mean something, and what stands for them in a list from Word and on the page of this app. */
const FORMATTING = /<(?:a|b|strong|i|em|h[1-6]|ul|ol|li|table|img|pre|code|blockquote|del|s|strike|sup|sub|kbd|mark|hr|math)\b|\bmso-list:|\srole=["']?heading\b/i;

/**
 * Whether clipboard HTML carries formatting worth converting. Plain text copied from a web page
 * usually arrives wrapped in a few `<span>`s; that is pasted as text.
 */
function hasRichFormatting(html: string): boolean {
  return FORMATTING.test(html);
}

type Company = {
  writer: Writer;
  suggestions: Suggestions;
  /** Whether formatted text is turned into Markdown when it is pasted. */
  converts: () => boolean;
  convert: (html: string) => Promise<string>;
  onPictures: (files: File[]) => void;
};

/** Listens to the keys and the clipboard of the text box. */
export function listen(area: HTMLTextAreaElement, { writer, suggestions, converts, convert, onPictures }: Company): () => void {
  /** After Escape, Tab leaves the text like any other field. */
  let free = false;
  let plainBreak = false;

  const press = (event: KeyboardEvent) => {
    if (event.isComposing) return;
    const bare = !event.ctrlKey && !event.metaKey && !event.altKey;
    if (bare && !event.shiftKey && suggestions.key(event.key)) {
      event.preventDefault();
      return;
    }
    plainBreak = event.key === "Enter" && event.shiftKey;
    if (event.key === "Escape") {
      free = true;
      return;
    }
    const leaving = free && event.key === "Tab";
    if (event.key !== "Shift") free = false;
    // AltGr counts as Ctrl and Alt together, and types signs of its own.
    const command = leaving || event.getModifierState("AltGraph") ? null : bare && event.key === "Tab" ? tab(event.shiftKey) : shortcut(event);
    if (command && (writer.run(command) || !bare)) event.preventDefault();
    else if (/^(?:Arrow|Page|Home$|End$)/.test(event.key)) writer.followKey();
  };

  // The keyboards of phones do not name the key, but they do say that a line ends.
  const before = (event: InputEvent) => {
    if (event.inputType !== "insertLineBreak" || event.isComposing) return;
    if (plainBreak) {
      plainBreak = false;
      return;
    }
    if (suggestions.key("Enter") || writer.run(enter)) event.preventDefault();
  };

  const put = (text: string) => {
    // It took a moment, and by now another document may be open.
    if (area.isConnected) writer.run(({ start, end }) => ({ from: start, to: end, insert: text, selStart: start + text.length, selEnd: start + text.length }));
  };
  const paste = (event: ClipboardEvent) => {
    const data = event.clipboardData;
    if (!data) return;
    const text = data.getData("text/plain");
    const pictures = [...data.files].filter((file) => file.type.startsWith("image/"));
    if (pictures.length > 0 && !text.trim()) {
      event.preventDefault();
      onPictures(pictures);
      return;
    }
    if (writer.run((state) => linkOver(state, text))) {
      event.preventDefault();
      return;
    }
    const html = data.getData("text/html");
    // Code editors put coloured text there, which would come out as anything but code.
    if (!converts() || !html || data.types.includes("vscode-editor-data") || !hasRichFormatting(html)) return;
    event.preventDefault();
    void convert(html).then(
      (markdown) => put(markdown || text),
      () => put(text),
    );
  };

  area.addEventListener("keydown", press);
  area.addEventListener("beforeinput", before);
  area.addEventListener("paste", paste);
  return () => {
    area.removeEventListener("keydown", press);
    area.removeEventListener("beforeinput", before);
    area.removeEventListener("paste", paste);
  };
}
