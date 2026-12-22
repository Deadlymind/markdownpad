import type { Edit, EditorState } from "@/lib/editor/commands";

/** For tests: a text with its selection drawn in, as in "one ⟨two⟩ three". */

export function stateOf(text: string): EditorState {
  const start = text.indexOf("⟨");
  const end = text.indexOf("⟩");
  return { value: text.replace(/[⟨⟩]/g, ""), start, end: end - 1 };
}

export function after({ value }: EditorState, edit: Edit | null): string | null {
  if (!edit) return null;
  const next = value.slice(0, edit.from) + edit.insert + value.slice(edit.to);
  return `${next.slice(0, edit.selStart)}⟨${next.slice(edit.selStart, edit.selEnd)}⟩${next.slice(edit.selEnd)}`;
}

/** What a command makes of a drawn text. */
export const run = (text: string, command: (state: EditorState) => Edit | null): string | null => after(stateOf(text), command(stateOf(text)));
