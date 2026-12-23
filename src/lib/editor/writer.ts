import { Cell } from "@/lib/cell";
import { type Carry, begin, beginning, readAt, sameCarry } from "@/lib/live/signs";
import { directionOf } from "@/lib/direction";
import { type Edit, type EditorState, offsetOfLine } from "./commands";
import type { Match } from "./find";
import { changeBetween, Steps } from "./steps";
import { Undoable } from "./undoable";

/**
 * The typed side of the editor. A text box takes the keys, so that spelling, dictation and foreign
 * keyboards all work the way the browser does them. Its own letters are transparent; what is seen
 * is a sheet under it that shows the same text, line for line, with the signs in the colour of
 * signs. Both are as high as the text, and the frame around them scrolls.
 */

export type Caret = { start: number; end: number; line: number; column: number };

type Parts = { area: HTMLTextAreaElement; sheet: HTMLElement; frame: HTMLElement; found: HTMLElement };
/** Where someone was in a document, and what can be undone there. */
type Spot = { start: number; end: number; top: number; steps: Steps };

/** Texts longer than this are shown in one colour, so that every key still lands at once. */
const LONG = 400_000;
/** Where the line being written rests in typewriter mode, from the top of the frame. */
const REST = 0.42;
const HIGHLIGHT = "found";

const span = (kind: string, text: string) => {
  const piece = document.createElement(kind === "sign" ? "b" : "i");
  piece.className = kind;
  piece.textContent = text;
  return piece;
};

export class Writer {
  readonly caret = new Cell<Caret>({ start: 0, end: 0, line: 1, column: 1 });
  /** Counts up whenever the lines may have moved. */
  readonly moved = new Cell(0);
  readonly canUndo = new Cell(false);
  readonly canRedo = new Cell(false);

  private parts: Parts | null = null;
  private box: Undoable | null = null;
  private lines: string[] = [];
  private carries: Carry[] = [];
  private plain = false;
  private doc = "";
  private top = 0;
  private readonly spots = new Map<string, Spot>();
  private matches: readonly Match[] = [];
  private active = -1;
  private focused = false;
  private typewriter = false;
  private lit: [number, number] = [-1, -1];
  private report: (text: string) => void = () => undefined;
  private frame = 0;
  private leave: (() => void)[] = [];

  /** Told every new text, while it is typed. */
  onText(report: (text: string) => void): void {
    this.report = report;
  }

  /** Takes over a text box that is on the page. What was open before goes on where it was left. */
  attach(parts: Parts, doc: string, text: string): () => void {
    this.parts = parts;
    this.doc = doc;
    this.lines = [];
    this.carries = [];
    const { area, frame } = parts;
    area.value = text;
    const spot = this.spots.get(doc) ?? { start: 0, end: 0, top: 0, steps: new Steps(area.value) };
    area.setSelectionRange(spot.start, spot.end);
    spot.steps.take(area.value, spot, performance.now());
    // It hears of a change before the paper does.
    this.box = new Undoable(
      area,
      () => {
        this.look();
        this.reveal();
      },
      spot.steps,
    );
    const typed = () => {
      this.paint();
      this.report(area.value);
      this.look();
      if (this.typewriter) this.centre();
    };
    const looked = () => {
      if (document.activeElement === area) this.look();
    };
    const scrolled = () => {
      if (frame.clientHeight > 0) this.top = frame.scrollTop;
    };
    let away = false;
    const resized = new ResizeObserver(() => {
      // Hidden for a while, some browsers have forgotten where the text stood.
      const hidden = frame.clientHeight === 0;
      if (away && !hidden) frame.scrollTop = this.top;
      away = hidden;
      if (!hidden) this.settle();
    });
    area.addEventListener("input", typed);
    frame.addEventListener("scroll", scrolled, { passive: true });
    document.addEventListener("selectionchange", looked);
    resized.observe(area);
    resized.observe(frame);
    const arrived = () => this.settle();
    document.fonts.addEventListener("loadingdone", arrived);
    this.leave = [
      () => area.removeEventListener("input", typed),
      () => frame.removeEventListener("scroll", scrolled),
      () => document.removeEventListener("selectionchange", looked),
      () => resized.disconnect(),
      () => document.fonts.removeEventListener("loadingdone", arrived),
      () => cancelAnimationFrame(this.frame),
    ];

    this.paint();
    frame.scrollTop = this.top = spot.top;
    this.look();
    return () => {
      const { start, end } = this.caret.get();
      this.spots.set(this.doc, { start, end, top: this.top, steps: spot.steps });
      for (const off of this.leave.splice(0)) off();
      this.box?.stop();
      this.parts = this.box = null;
    };
  }

  /** Everything that depends on where the lines are has to look again. */
  private settle(): void {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      this.moved.set(this.moved.get() + 1);
      this.markFound();
    });
  }

  /** The same document, changed from outside: by another tab, or by another language. */
  take(text: string): void {
    if (!this.parts || this.parts.area.value === text) return;
    const { area } = this.parts;
    const { selectionStart, selectionEnd } = area;
    // The caret stays with the words it stood at, also when something has been put in before them.
    const { from, gone, came } = changeBetween(area.value, text);
    const moved = (at: number) => (at <= from ? at : at >= from + gone.length ? at - gone.length + came.length : from + came.length);
    area.value = text;
    area.setSelectionRange(moved(selectionStart), moved(selectionEnd));
    this.box?.take();
    this.paint();
    this.look();
  }

  state(): EditorState {
    const area = this.parts?.area;
    return area ? { value: area.value, start: area.selectionStart, end: area.selectionEnd } : { value: "", start: 0, end: 0 };
  }

  /** Runs a command on the text. It becomes one step to undo. What was done elsewhere leaves the focus there. */
  run(command: (state: EditorState) => Edit | null, { stay = false }: { stay?: boolean } = {}): boolean {
    if (!this.box) return false;
    const edit = command(this.state());
    if (!edit) return false;
    if (!stay) this.focus();
    this.box.put(edit);
    this.look();
    if (!stay) this.reveal();
    return true;
  }

  undo(): void {
    this.box?.go(false);
  }

  redo(): void {
    this.box?.go(true);
  }

  focus(): void {
    this.parts?.area.focus({ preventScroll: true });
  }

  select(from: number, to = from): void {
    if (!this.parts) return;
    this.focus();
    this.parts.area.setSelectionRange(from, to);
    this.look();
    this.reveal();
  }

  /** Puts the caret at the start of a line, and the line near the top. */
  goTo(line: number): void {
    if (!this.parts) return;
    const at = offsetOfLine(this.parts.area.value, line);
    this.parts.area.setSelectionRange(at, at);
    this.look();
    this.parts.frame.scrollTop = Math.max(0, (line < this.count() ? this.places()(line) : 0) - 28);
  }

  // What is seen -----------------------------------------------------------------------------

  /** Writes the lines that changed since the last time. */
  private paint(): void {
    if (!this.parts) return;
    const { area, sheet } = this.parts;
    const text = area.value;
    const next = text.split("\n");
    const plain = text.length > LONG;
    if (plain !== this.plain) {
      this.plain = plain;
      this.lines = [];
      this.carries = [];
    }
    const old = this.lines;
    if (old.length === 0) sheet.replaceChildren();

    let head = 0;
    const most = Math.min(old.length, next.length);
    while (head < most && old[head] === next[head]) head++;
    let tail = 0;
    while (tail < most - head && old[old.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
    if (head === next.length && head === old.length) return;

    // What a line means can depend on the one below it: a row of dashes turns it into a table. And
    // what the first line means depends on whether the front matter it opens is ever closed.
    const opening = plain ? begin : beginning(next);
    const from = this.carries[0] && sameCarry(opening, this.carries[0]) ? Math.max(0, head - 1) : 0;
    const to = next.length - tail;
    const below = old.length - tail;
    const rows = sheet.children;
    for (let i = below - 1; i >= to; i--) rows[i].remove();
    const fresh = document.createDocumentFragment();
    for (let i = below; i < to; i++) fresh.append(document.createElement("div"));
    sheet.insertBefore(fresh, rows[below] ?? null);
    const carries = [...this.carries.slice(0, from), ...new Array<Carry | undefined>(to - from), ...this.carries.slice(below)];
    let carry = from === 0 ? opening : (this.carries[from] ?? begin);
    this.lines = next;

    for (let i = from; i < next.length; i++) {
      const known = carries[i];
      // Below the change everything stays as it is, as soon as a line starts out as it did before.
      if (i >= to && known && sameCarry(known, carry)) break;
      carries[i] = carry;
      if (plain) this.write(rows[i], next[i], null);
      else {
        const read = readAt(next, i, carry);
        this.write(rows[i], next[i], read.pieces);
        carry = read.carry;
      }
    }
    this.carries = carries.map((known) => known ?? begin);

    const direction = directionOf(text, document.documentElement.dir === "rtl" ? "rtl" : "ltr");
    if (area.dir !== direction) area.dir = sheet.dir = direction;
    // Before the sheet had grown, the text box may have scrolled inside itself.
    area.scrollTop = 0;
    this.lit = [-1, -1];
    this.settle();
  }

  private write(row: Element, line: string, pieces: ReturnType<typeof readAt>["pieces"] | null): void {
    row.classList.toggle("head", pieces?.[0]?.kind === "sign" && /^ {0,3}#{1,6}\s/.test(line));
    if (line === "") row.replaceChildren(document.createElement("br"));
    else if (!pieces) row.textContent = line;
    else row.replaceChildren(...pieces.map(({ from, to, kind }) => (kind === "text" ? line.slice(from, to) : span(kind, line.slice(from, to)))));
  }

  /** Reads where the caret is, and what can be undone. */
  private look(): void {
    if (!this.parts || !this.box) return;
    const { area, sheet } = this.parts;
    this.canUndo.set(this.box.steps.canUndo);
    this.canRedo.set(this.box.steps.canRedo);
    const { selectionStart: start, selectionEnd: end, value } = area;
    let line = 1;
    let from = 0;
    for (let at = value.indexOf("\n"); at !== -1 && at < start; at = value.indexOf("\n", at + 1)) {
      line++;
      from = at + 1;
    }
    const before = this.caret.get();
    const column = start - from + 1;
    if (before.start !== start || before.end !== end || before.line !== line || before.column !== column) this.caret.set({ start, end, line, column });
    if (!this.focused) return;

    // The paragraph around the caret stays lit.
    let first = line - 1;
    let last = value.slice(0, end).split("\n").length - 1;
    while (first > 0 && this.lines[first]?.trim() && this.lines[first - 1]?.trim()) first--;
    while (last < this.lines.length - 1 && this.lines[last]?.trim() && this.lines[last + 1]?.trim()) last++;
    if (first === this.lit[0] && last === this.lit[1]) return;
    this.lit = [first, last];
    for (const row of sheet.querySelectorAll(".lit")) row.classList.remove("lit");
    for (let i = first; i <= last; i++) sheet.children[i]?.classList.add("lit");
  }

  setFocused(on: boolean): void {
    this.focused = on;
    this.lit = [-1, -1];
    if (!on) for (const row of this.parts?.sheet.querySelectorAll(".lit") ?? []) row.classList.remove("lit");
    this.look();
  }

  setTypewriter(on: boolean): void {
    this.typewriter = on;
    if (on) requestAnimationFrame(() => this.centre());
  }

  /** The place of a character in the window. */
  boxOf(offset: number): DOMRect | null {
    if (!this.parts) return null;
    const { sheet } = this.parts;
    let start = 0;
    let line = 0;
    while (line < this.lines.length - 1 && start + this.lines[line].length < offset) start += this.lines[line++].length + 1;
    const row = sheet.children[line];
    if (!row) return null;
    const range = document.createRange();
    const point = this.pointAt(row, offset - start);
    if (!point) return row.getBoundingClientRect();
    range.setStart(...point);
    range.collapse(true);
    const box = range.getClientRects()[0];
    if (box) return box;
    const whole = row.getBoundingClientRect();
    return new DOMRect(sheet.dir === "rtl" ? whole.right : whole.left, whole.top, 0, whole.height);
  }

  private pointAt(row: Element, offset: number): [Text, number] | null {
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    let left = offset;
    let node = walker.nextNode() as Text | null;
    while (node) {
      if (left <= node.length) return [node, left];
      left -= node.length;
      node = walker.nextNode() as Text | null;
    }
    return null;
  }

  /** Brings the caret into sight, with some room around it. */
  reveal(): void {
    if (this.typewriter) {
      this.centre();
      return;
    }
    if (!this.parts) return;
    const { frame, area } = this.parts;
    const box = this.boxOf(area.selectionEnd);
    if (!box) return;
    const view = frame.getBoundingClientRect();
    const room = Math.min(80, view.height / 5);
    if (box.top < view.top + room) frame.scrollTop -= view.top + room - box.top;
    else if (box.bottom > view.bottom - room) frame.scrollTop += box.bottom - view.bottom + room;
  }

  /** Moves the paper instead of the caret, as a typewriter does. */
  centre(): void {
    if (!this.parts) return;
    const { frame, area } = this.parts;
    const box = this.boxOf(area.selectionEnd);
    if (!box) return;
    const view = frame.getBoundingClientRect();
    frame.scrollTop += box.top - view.top - view.height * REST;
  }

  /** Called after a key that moves the caret without changing the text. */
  followKey(): void {
    if (this.typewriter) requestAnimationFrame(() => this.centre());
  }

  /** How many lines there are. */
  count(): number {
    return Math.max(1, this.lines.length);
  }

  /** Tells where a line begins, from the top of the frame's content. */
  places(): (line: number) => number {
    if (!this.parts) return () => 0;
    const { sheet, frame } = this.parts;
    const base = frame.getBoundingClientRect().top - frame.scrollTop;
    return (line) => (sheet.children[line]?.getBoundingClientRect().top ?? base) - base;
  }

  lineHeight(): number {
    return this.parts ? parseFloat(getComputedStyle(this.parts.area).lineHeight) || 28 : 28;
  }

  scroller(): HTMLElement | null {
    return this.parts?.frame ?? null;
  }

  // What was found ---------------------------------------------------------------------------

  setFound(matches: readonly Match[], active: number, show: boolean): void {
    this.matches = matches;
    this.active = active;
    this.markFound();
    const match = matches[active];
    if (!show || !match || !this.parts) return;
    const box = this.boxOf(match.from);
    const view = this.parts.frame.getBoundingClientRect();
    if (box && (box.top < view.top + 40 || box.bottom > view.bottom - 60)) this.parts.frame.scrollTop += box.top - view.top - view.height / 3;
  }

  private markFound(): void {
    if (!this.parts) return;
    const { sheet, frame, found } = this.parts;
    const marks = "highlights" in CSS ? CSS.highlights : null;
    marks?.delete(HIGHLIGHT);
    found.replaceChildren();
    if (this.matches.length === 0) return;

    const starts: number[] = [];
    let sum = 0;
    for (const line of this.lines) {
      starts.push(sum);
      sum += line.length + 1;
    }
    let line = 0;
    const point = (offset: number): [Text, number] | null => {
      while (line < starts.length - 1 && starts[line + 1] <= offset) line++;
      return this.pointAt(sheet.children[line], offset - starts[line]);
    };
    const highlight = marks ? new Highlight() : null;
    this.matches.forEach(({ from, to }, index) => {
      const a = point(from);
      const b = point(to);
      if (!a || !b) return;
      const range = document.createRange();
      range.setStart(...a);
      range.setEnd(...b);
      highlight?.add(range);
      if (index !== this.active) return;
      // The one the search stands at gets a box around it, in every browser.
      const base = found.getBoundingClientRect();
      for (const box of range.getClientRects()) {
        const mark = document.createElement("i");
        mark.style.cssText = `left:${box.left - base.left}px;top:${box.top - base.top}px;width:${box.width}px;height:${box.height}px`;
        found.append(mark);
      }
    });
    if (highlight) marks?.set(HIGHLIGHT, highlight);
    frame.dataset.found = String(this.matches.length);
  }
}
