import { Cell } from "@/lib/cell";
import { smallestEdit } from "./commands";
import { findMatches, type FindOptions, type FindResult, replaceAll, replacementFor } from "./find";
import type { Writer } from "./writer";

export type Search = {
  open: boolean;
  /** The second row, for replacing, is shown. */
  replacing: boolean;
  query: string;
  replacement: string;
  options: FindOptions;
  result: FindResult;
  /** The match the search stands at, or -1. */
  active: number;
  /** Counts how often the bar was asked for, so that its field can take the focus again. */
  asked: number;
};

const PLAIN: FindOptions = { caseSensitive: false, wholeWord: false, regex: false };
const NOTHING: FindResult = { matches: [], error: null, truncated: false };
/** A longer selection is a passage to work on, not something to look for. */
const SEED = 200;

type Text = Pick<Writer, "state" | "run" | "setFound" | "select" | "focus">;

/** Finding and replacing in the document that is open. */
export class Finder {
  readonly state = new Cell<Search>({ open: false, replacing: false, query: "", replacement: "", options: PLAIN, result: NOTHING, active: -1, asked: 0 });
  private readonly writer: Text;

  constructor(writer: Text) {
    this.writer = writer;
  }

  private set(next: Partial<Search>, show = false): void {
    const state = { ...this.state.get(), ...next };
    this.state.set(state);
    this.writer.setFound(state.open ? state.result.matches : [], state.active, show);
  }

  /** Looks again, and stands at the first match that ends behind `from`. */
  private look(next: Partial<Search>, from: number, show: boolean): void {
    const { query, options } = { ...this.state.get(), ...next };
    const result = findMatches(this.writer.state().value, query, options);
    const nearest = result.matches.findIndex(({ to }) => to > from);
    this.set({ ...next, result, active: result.matches.length === 0 ? -1 : Math.max(0, nearest) }, show);
  }

  /** Opens the bar with what is selected, if that is one line. */
  open(replacing = false): void {
    const { value, start, end } = this.writer.state();
    const selected = value.slice(start, end);
    const before = this.state.get();
    const query = selected && selected.length <= SEED && !selected.includes("\n") ? selected : before.query;
    this.look({ open: true, replacing: replacing || before.replacing, query, asked: before.asked + 1 }, start, true);
  }

  /** Opens the bar for a word that was found in the list of documents. */
  openWith(query: string): void {
    this.look({ open: true, query, options: PLAIN, asked: this.state.get().asked + 1 }, 0, true);
  }

  close(): void {
    const { open, result, active } = this.state.get();
    if (!open) return;
    this.set({ open: false });
    const match = result.matches[active];
    if (match) this.writer.select(match.from, match.to);
    else this.writer.focus();
  }

  ask(query: string): void {
    const { result, active } = this.state.get();
    this.look({ query }, result.matches[active]?.from ?? this.writer.state().start, true);
  }

  setOption(name: keyof FindOptions, on: boolean): void {
    const { options, result, active } = this.state.get();
    this.look({ options: { ...options, [name]: on } }, result.matches[active]?.from ?? 0, true);
  }

  setReplacement(replacement: string): void {
    this.set({ replacement });
  }

  setReplacing(replacing: boolean): void {
    this.set({ replacing });
  }

  step(back = false): void {
    const { result, active } = this.state.get();
    const count = result.matches.length;
    if (count > 0) this.set({ active: (active + (back ? -1 : 1) + count) % count }, true);
  }

  /** Replaces the match it stands at and goes on to the next one behind the new text. */
  replace(): void {
    const { result, active, query, replacement, options } = this.state.get();
    const match = result.matches[active];
    if (!match) return;
    const { value } = this.writer.state();
    const insert = replacementFor(value, match, query, replacement, options);
    const after = match.from + insert.length;
    this.writer.run(() => ({ from: match.from, to: match.to, insert, selStart: after, selEnd: after }), { stay: true });
    // Staying at the same number would replace the new text again whenever it contains the old one.
    this.look({}, after, true);
  }

  /** Replaces every match as one step. Returns how many there were. */
  replaceAll(): number {
    const { result, query, replacement, options } = this.state.get();
    const { value } = this.writer.state();
    const next = replaceAll(value, query, replacement, options);
    if (result.matches.length === 0 || next === value) return 0;
    this.writer.run(() => smallestEdit(value, next), { stay: true });
    this.look({}, 0, false);
    return result.matches.length;
  }

  /** The text has changed, or another document is open. */
  refresh(): void {
    const { open, active, result } = this.state.get();
    if (!open) return;
    const at = result.matches[active]?.from ?? 0;
    this.look({}, at, false);
  }
}
