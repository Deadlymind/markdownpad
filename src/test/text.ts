import type { Edit, EditorState } from "@/lib/editor/commands";
import type { Match } from "@/lib/editor/find";
import { after, stateOf } from "./marked";

/** For tests: stands in for the text box. The selection is drawn in, as in "one ⟨two⟩ three". */
export class PlainText {
  private now: EditorState;
  shown: { matches: readonly Match[]; active: number } = { matches: [], active: -1 };

  constructor(text: string) {
    this.now = stateOf(text);
  }

  state = (): EditorState => this.now;
  focus = (): void => undefined;

  run = (command: (state: EditorState) => Edit | null): boolean => {
    const edit = command(this.now);
    const next = after(this.now, edit);
    if (next !== null) this.now = stateOf(next);
    return edit !== null;
  };

  select = (start: number, end = start): void => {
    this.now = { ...this.now, start, end };
  };

  /** What a key would do. */
  type(text: string): void {
    this.run(({ start, end }) => ({ from: start, to: end, insert: text, selStart: start + text.length, selEnd: start + text.length }));
  }

  setFound = (matches: readonly Match[], active: number): void => {
    this.shown = { matches, active };
  };

  drawn(): string {
    const { value, start, end } = this.now;
    return `${value.slice(0, start)}⟨${value.slice(start, end)}⟩${value.slice(end)}`;
  }
}
