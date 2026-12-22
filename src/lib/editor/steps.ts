import type { Edit } from "./commands";

/**
 * What can be undone in a text box. Browsers keep steps of their own, but no two agree what a step
 * is. One takes back a whole page of writing at once, another a single letter, because it starts a
 * new step whenever something is taken off the page, and here the page changes with every key. So a
 * step is what someone who writes would call one: a sentence, a stretch without a pause, the words
 * that were just deleted, a command.
 */

export type Span = { start: number; end: number };
export type Kind = "typing" | "deleting" | "other";

type Change = { from: number; gone: string; came: string };
type Step = Change & { kind: Kind; before: Span; after: Span; at: number };

/** After a longer pause the next letter starts a new step. */
const PAUSE = 1200;
/** What is kept of one document: so many steps, and so many characters in them. */
const STEPS = 1000;
const ROOM = 5_000_000;
/** The end of a sentence or a line, with whatever may follow its last sign. */
const ENDED = /(?:[.!?…]["'”’»)\]*_]*\s|[。！？][」』”’）]*|\n)\s*$/;

/** What a text box says about a change, as one of the three kinds. A word that is put together from several keys can be taken away and set again. */
export function kindOf(inputType: string): Kind {
  if (/^(?:insert(?:Text|LineBreak|Paragraph|CompositionText|FromComposition)|deleteCompositionText)$/.test(inputType)) return "typing";
  return /^delete(?!ByCut|ByDrag)/.test(inputType) ? "deleting" : "other";
}

/** Where two texts differ. One letter more in a row of the same letters could be any of them; it is the one at the caret, or without one the last. */
export function changeBetween(old: string, now: string, caret = -1): Change {
  const most = Math.min(old.length, now.length);
  let head = 0;
  while (head < most && old.charCodeAt(head) === now.charCodeAt(head)) head++;
  let tail = 0;
  while (tail < most - head && old.charCodeAt(old.length - 1 - tail) === now.charCodeAt(now.length - 1 - tail)) tail++;
  const gone = old.length - tail - head;
  const came = now.length - tail - head;
  if (gone === 0 || came === 0) {
    const from = caret - came;
    const [long, length] = came > 0 ? [now, came] : [old, gone];
    if (from >= 0 && from < head && long.slice(from, head) === long.slice(from + length, head + length)) head = from;
  }
  return { from: head, gone: old.slice(head, head + gone), came: now.slice(head, head + came) };
}

/** Adds a change to the step before it, if it goes on where that one was. */
function grow(step: Step, { from, gone, came }: Change): boolean {
  if (step.kind === "typing") {
    const end = step.from + step.came.length;
    // Not only at the end: some scripts put their letters together from several keys.
    if (from < step.from || from + gone.length > end) return false;
    if (from === end && ENDED.test(step.came.slice(-16)) && /^\S/.test(came)) return false;
    const at = from - step.from;
    step.came = step.came.slice(0, at) + came + step.came.slice(at + gone.length);
    return true;
  }
  if (came || step.came) return false;
  // Backspace eats its way back, Delete stays where it is.
  if (from + gone.length === step.from) step.gone = gone + step.gone;
  else if (from === step.from) step.gone += gone;
  else return false;
  step.from = from;
  return true;
}

export class Steps {
  private text: string;
  private readonly done: Step[] = [];
  private readonly undone: Step[] = [];
  /** Whatever comes next is a step of its own. */
  private closed = true;

  constructor(text: string) {
    this.text = text;
  }

  get canUndo(): boolean {
    return this.done.length > 0;
  }

  get canRedo(): boolean {
    return this.undone.length > 0;
  }

  /** Takes in what has become of the text, and what was selected before and after. */
  record(text: string, kind: Kind, before: Span, after: Span, at: number): void {
    if (text === this.text) return;
    const change = changeBetween(this.text, text, after.end);
    this.text = text;
    this.undone.length = 0;
    const last = this.done.at(-1);
    if (last && !this.closed && last.kind === kind && at - last.at <= PAUSE && grow(last, change)) {
      last.after = after;
      last.at = at;
      if (last.gone === last.came) this.done.pop();
      return;
    }
    this.done.push({ ...change, kind, before, after, at });
    this.closed = kind === "other";
    let size = this.done.reduce((sum, step) => sum + step.gone.length + step.came.length, 0);
    while (this.done.length > 1 && (this.done.length > STEPS || size > ROOM)) {
      const first = this.done.shift();
      if (first) size -= first.gone.length + first.came.length;
    }
  }

  /** The text was changed elsewhere, in another tab or by another language. That counts only for someone who has steps of their own to go back to. */
  take(text: string, { start, end }: Span, at: number): void {
    if (text === this.text) return;
    if (this.canUndo) this.record(text, "other", { start, end }, { start, end }, at);
    this.text = text;
    this.undone.length = 0;
  }

  /** The edit that takes back the last step, or null when there is none. */
  undo(): Edit | null {
    const step = this.done.pop();
    if (!step) return null;
    this.undone.push(step);
    return this.edit(step.from, step.came, step.gone, step.before);
  }

  /** The edit that makes the last undone step again. */
  redo(): Edit | null {
    const step = this.undone.pop();
    if (!step) return null;
    this.done.push(step);
    return this.edit(step.from, step.gone, step.came, step.after);
  }

  private edit(from: number, gone: string, insert: string, { start, end }: Span): Edit {
    this.closed = true;
    this.text = this.text.slice(0, from) + insert + this.text.slice(from + gone.length);
    return { from, to: from + gone.length, insert, selStart: start, selEnd: end };
  }
}
