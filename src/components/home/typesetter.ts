import { t } from "@/i18n";
import { toast } from "@/kit";
import { directionOf } from "@/lib/direction";
import { continueOnEnter, type Edit, insertLink, lineStartAt, toggleTaskAtLine, toggleWrap } from "@/lib/editor/commands";
import { Undoable } from "@/lib/editor/undoable";
import { charAt, forgetFonts, look, type Look, type Typewriter, typewriter, wordNear } from "@/lib/live/measure";
import { caretAt, lineUp, offsetNear, place, type Placed } from "@/lib/live/place";
import { readSource } from "@/lib/live/signs";
import type { Line } from "./room";

/**
 * One document on two layers: the finished page, made by the Markdown engine, and over it the text
 * it was made from, every word on its twin. Both show the same caret and the same selection. The
 * keyboard goes to a text box one line high that travels with the caret, so typing, paste,
 * dictation and foreign keyboards work as they do everywhere else.
 */

type Parts = { stage: HTMLElement; page: HTMLElement; typed: HTMLElement; marks: HTMLElement; box: HTMLTextAreaElement };
type Reports = {
  /** Both layers stand. */
  placed: () => void;
  /** The visitor has changed the text. */
  changed: (source: string) => void;
  /** `page` holds what has become of the text. */
  drawn: (page: HTMLElement) => void;
};

const TRACKING = -0.025;

const load = async () => {
  const [engine, { sanitizeHtml }, { enhance, keepDrawings }] = await Promise.all([import("@/lib/markdown/engine"), import("@/lib/markdown/sanitize"), import("@/lib/markdown/enhance")]);
  return { ...engine, sanitizeHtml, enhance, keepDrawings };
};
type Engine = Awaited<ReturnType<typeof load>>;
let engine: Engine | null = null;
let loading: Promise<Engine> | null = null;

function getEngine(): Promise<Engine> {
  loading ??= load().then(
    (loaded) => {
      engine = loaded;
      return loaded;
    },
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}

const element = (name: string, className: string, style = "") => {
  const made = document.createElement(name);
  made.className = className;
  if (style) made.style.cssText = style;
  return made;
};

/** Letters that join their neighbours, and pictures, are not taken apart. */
const APART = /^[\u0020-\u024f\u0370-\u04ff\u2010-\u2027]+$/;

/**
 * A typewriter never strikes twice the same. Every letter has its own way of sitting a little too
 * high or too low, because its type is soldered on like that, and now and then the ribbon is dry.
 */
function strikes(text: string, at: number): (Node | string)[] {
  if (!APART.test(text)) return [text];
  return [...text].map((letter, index) => {
    if (letter === " ") return letter;
    const type = Math.imul(letter.charCodeAt(0), 2654435761) >>> 28;
    const dry = (Math.imul(at + index + 7, 1597334677) ^ Math.imul(letter.charCodeAt(0), 3812015801)) >>> 29 === 0;
    const strike = element("i", `strike t${type % 8}${dry ? " dry" : ""}`);
    strike.textContent = letter;
    return strike;
  });
}

export class Typesetter {
  private source: string;
  private seen: Look | null = null;
  private placed: Placed | null = null;
  private face: Typewriter | null = null;
  private ticket = 0;
  private frame = 0;
  private stopped = false;
  /** Within sight, or nearly. Before that nothing heavy is loaded for this document. */
  private near = false;
  private waiting = false;
  /** Where the up and down keys aim, so that short lines do not pull the caret to the left. */
  private goal: number | null = null;
  private anchor = 0;
  private pressed = false;
  private readonly text: Undoable;
  private readonly leave: (() => void)[] = [];

  constructor(
    private readonly parts: Parts,
    private readonly line: Line,
    private readonly reports: Reports,
  ) {
    this.source = parts.box.value;
    this.text = new Undoable(parts.box, () => this.moved());
  }

  start(): void {
    const { page, stage, box } = this.parts;
    const on = <K extends keyof DocumentEventMap>(name: K, run: (event: DocumentEventMap[K]) => void) => {
      document.addEventListener(name, run);
      this.leave.push(() => document.removeEventListener(name, run));
    };
    on("selectionchange", () => {
      if (document.activeElement === box) this.mark();
    });
    const observer = new ResizeObserver(() => this.later());
    this.leave.push(() => observer.disconnect());
    const undrawn = () => page.querySelector(".md-mermaid:not([data-rendered])") !== null;
    const sight = new IntersectionObserver(
      (entries) => {
        this.near = entries.some((entry) => entry.isIntersecting);
        if (!this.near || !(this.waiting || undrawn())) return;
        this.waiting = false;
        void this.draw(false);
      },
      { rootMargin: "1200px 0px" },
    );
    sight.observe(stage);
    this.leave.push(() => sight.disconnect());

    // A drawing has the colours of the theme it was made in.
    const theme = new MutationObserver(() => {
      if (!page.querySelector(".md-mermaid svg[id^=md-mermaid]")) return;
      if (this.near) void this.draw(false);
      else this.waiting = true;
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    this.leave.push(() => theme.disconnect());

    // The names after the first are stand-ins, and one that is not on this device counts as an error.
    const [family] = getComputedStyle(this.parts.typed).fontFamily.split(",");
    const ready = Promise.all([document.fonts.load(`400 20px ${family}`), document.fonts.ready]).catch(() => undefined);
    // A typeface that does not arrive must not keep the page waiting.
    const patience = new Promise((resolve) => setTimeout(resolve, 2500));
    void Promise.race([ready, patience]).then(() => {
      if (this.stopped) return;
      this.layout();
      observer.observe(page);
      observer.observe(stage);
      this.reports.placed();
    });
    const arrived = () => {
      forgetFonts();
      this.face = null;
      this.later();
    };
    document.fonts.addEventListener("loadingdone", arrived);
    this.leave.push(() => document.fonts.removeEventListener("loadingdone", arrived));
  }

  stop(): void {
    this.stopped = true;
    this.ticket++;
    cancelAnimationFrame(this.frame);
    this.text.stop();
    for (const off of this.leave.splice(0)) off();
  }

  /** Puts another text in. Whoever had written something can still go back to it. */
  replace(source: string): void {
    if (source === this.source) return;
    this.source = source;
    this.parts.box.value = source;
    this.parts.box.setSelectionRange(source.length, source.length);
    this.text.take();
    if (this.near) void this.draw(false);
    else this.waiting = true;
  }

  private later(): void {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      if (!this.stopped) this.layout();
    });
  }

  private async draw(edited: boolean): Promise<void> {
    const ticket = ++this.ticket;
    const { page } = this.parts;
    if (!engine) {
      try {
        await getEngine();
      } catch {
        toast.error(t("The part that sets the page could not be loaded. Check your connection and type on."), { id: "typesetter" });
        return;
      }
    }
    if (!engine || ticket !== this.ticket) return;
    const options = { math: true, mermaid: true };
    let result = engine.renderMarkdown(this.source, options);
    if (result.needsHighlighter) {
      await engine.loadHighlighter().catch(() => undefined);
      if (ticket !== this.ticket) return;
      result = engine.renderMarkdown(this.source, options);
    }
    engine.keepDrawings(page);
    page.innerHTML = engine.sanitizeHtml(result.html);
    page.dir = directionOf(this.source);
    const finished = engine.enhance(page, { images: null, imageMode: "object", mathOutput: "htmlAndMathml", look: "serif", dark: document.documentElement.classList.contains("dark"), interactive: true });
    this.layout();
    if (edited) this.reveal();
    this.reports.drawn(page);
    await finished;
    if (ticket !== this.ticket) return;
    this.layout();
    this.reports.drawn(page);
  }

  private layout(): void {
    const { page, stage, typed } = this.parts;
    // Not on the page at this window size.
    if (stage.offsetWidth === 0 || this.waiting) return;
    this.face ??= typewriter(getComputedStyle(typed).fontFamily, TRACKING);
    this.seen = look(page, stage);
    this.placed = place(this.source, this.seen, this.face);
    if (this.placed.short.length > 0) {
      for (const { line, height } of this.placed.short) {
        const drawing = page.querySelector<HTMLElement>(`:is(.md-math-block, .md-mermaid)[data-line="${line}"]`);
        if (drawing) drawing.style.minHeight = `${height}px`;
      }
      this.seen = look(page, stage);
      this.placed = place(this.source, this.seen, this.face);
    }
    this.paint();
    this.mark();
  }

  /** Writes the typed layer: guide lines first, then every chunk with its signs in the colour of signs. */
  private paint(): void {
    const { seen, placed, face, source } = this;
    if (!seen || !placed || !face) return;
    const { typed } = this.parts;
    const sheet = document.createDocumentFragment();

    const guides = new Map<number, number>();
    for (const word of seen.words) if (!word.code) guides.set(Math.round(word.base), word.size);
    for (const [base, size] of guides) {
      const large = size > seen.size * 1.7;
      const [left, right] = large ? [0, seen.width] : [seen.column.left, seen.column.right];
      sheet.append(element("i", "guide", `left:${left}px;width:${right - left}px;top:${base}px`));
      // Lettering has a second line, for the height of the small letters.
      if (large) sheet.append(element("i", "guide", `left:${left}px;width:${right - left}px;top:${base - size * 0.5}px`));
    }
    const height = this.parts.page.offsetHeight;
    for (const x of [seen.column.left, seen.column.right]) sheet.append(element("i", "guide edge", `left:${x}px;height:${height}px`));

    const pieces = readSource(source);
    let start = 0;
    const starts = source.split("\n").map((line) => {
      const at = start;
      start += line.length + 1;
      return at;
    });
    for (const item of placed.items) {
      if (item.to === item.from) continue;
      const span = element("span", item.code ? "typed code" : "typed", `left:${item.left}px;top:${item.base - face.drop * item.size}px;font-size:${item.size}px`);
      if (item.rtl) {
        span.dir = "rtl";
        span.style.left = "auto";
        span.style.right = `${seen.width - item.left - item.width}px`;
      }
      for (const piece of pieces[item.line]) {
        const from = Math.max(item.from, starts[item.line] + piece.from);
        const to = Math.min(item.to, starts[item.line] + piece.to);
        if (from >= to) continue;
        const text = strikes(source.slice(from, to), from - starts[item.line]);
        if (piece.kind === "text" || piece.kind === "code") span.append(...text);
        else {
          const sign = element("b", piece.kind === "sign" ? "sign" : "aside");
          sign.append(...text);
          span.append(sign);
        }
      }
      sheet.append(span);
    }
    typed.replaceChildren(element("div", "strokes"), sheet);
  }

  /** Draws the caret and the selection on both sides, and moves the text box to the caret. */
  private mark(): void {
    const { seen, placed, face, source } = this;
    if (!seen || !placed || !face) return;
    const { box, typed, marks } = this.parts;
    const focused = document.activeElement === box;
    const from = box.selectionStart;
    const to = box.selectionEnd;
    const strokes = typed.querySelector(".strokes");
    const here = caretAt(placed.items, source, box.selectionDirection === "backward" ? from : to, face);
    if (here) {
      const top = here.item.base - here.item.size;
      box.style.transform = `translate(${Math.min(here.left, seen.width - 4)}px, ${top}px)`;
      box.style.height = `${here.item.size * 1.4}px`;
    }
    if (!strokes) return;
    strokes.replaceChildren();
    marks.replaceChildren();
    if (!focused) return;

    const stroke = (parent: Element, name: string, left: number, base: number, size: number, width?: number) =>
      parent.append(element("i", name, `left:${left}px;top:${base - size * 0.86}px;height:${size * 1.18}px${width === undefined ? "" : `;width:${width}px`}`));

    if (from === to) {
      if (here) stroke(strokes, "caret", here.left, here.item.base, here.item.size);
      const spot = this.pageCaret(from);
      if (spot) stroke(marks, "caret", spot.left, spot.base, spot.size);
      return;
    }
    placed.items.forEach((item, index) => {
      const a = Math.max(from, item.from);
      const b = Math.min(to, item.to);
      if (a >= b) return;
      const text = (x: number, y: number) => face.width(source.slice(x, y), item.size, item.code);
      let width = text(a, b);
      const left = item.rtl ? item.left + item.width - text(item.from, b) : item.left + text(item.from, a);
      const next = placed.items[index + 1];
      // The space between two selected words is selected too.
      if (!item.rtl && next && to > next.from && Math.abs(next.base - item.base) < 3 && next.left > left) width = next.left - left;
      stroke(strokes, "chosen", left, item.base, item.size, width);
    });
    seen.words.forEach((word, index) => {
      const chunk = placed.chunks[placed.twins[index]];
      if (!chunk) return;
      const first = chunk.at.findIndex((at) => at >= from);
      const last = chunk.at.findLastIndex((at) => at < to);
      if (first === -1 || last < first) return;
      const a = charAt(seen, index, first, this.parts.stage);
      const b = charAt(seen, index, last, this.parts.stage);
      if (!a || !b) return;
      const left = Math.min(a.left, b.left);
      let right = Math.max(a.right, b.right);
      const next = seen.words[index + 1];
      const after = placed.chunks[placed.twins[index + 1]];
      if (next && after && !word.rtl && Math.abs(next.base - word.base) < 3 && next.left > left && (after.at[0] ?? to) < to) right = next.left;
      stroke(marks, "chosen", left, word.base, word.size, right - left);
    });
  }

  /** Where an offset of the source is on the finished page, or null when nothing there shows it. */
  private pageCaret(offset: number): { left: number; base: number; size: number } | null {
    const { seen, placed, source } = this;
    if (!seen || !placed) return null;
    const line = source.slice(0, offset).split("\n").length - 1;
    const own = placed.chunks.map((chunk, index) => ({ chunk, word: placed.twins.indexOf(index) })).filter(({ chunk, word }) => chunk.line === line && word !== -1);
    const behind = own.findLast(({ chunk }) => (chunk.at[0] ?? chunk.from) <= offset);
    const ahead = own.find(({ chunk }) => (chunk.at[0] ?? chunk.from) > offset);
    const stage = this.parts.stage;
    if (behind) {
      const word = seen.words[behind.word];
      const char = behind.chunk.at.findIndex((at) => at >= offset);
      if (char !== -1) {
        const spot = charAt(seen, behind.word, char, stage);
        return spot && { left: word.rtl ? spot.right : spot.left, base: word.base, size: word.size };
      }
      // Behind the word: every space moves the caret on, up to the next word.
      const spaces = Math.max(0, offset - behind.chunk.to) * word.size * 0.25;
      const next = ahead && seen.words[ahead.word];
      const room = next && Math.abs(next.base - word.base) < 3 ? (word.rtl ? word.left - next.right : next.left - word.right) : Number.POSITIVE_INFINITY;
      const along = Math.min(spaces, Math.max(0, room));
      return { left: word.rtl ? word.left - along : word.right + along, base: word.base, size: word.size };
    }
    if (ahead) {
      const word = seen.words[ahead.word];
      return { left: word.rtl ? word.right : word.left, base: word.base, size: word.size };
    }
    for (const [from, code] of seen.code) if (line >= from && line < from + 400 && placed.items.some((item) => item.line === line && item.code)) return { left: code.left, base: code.base + (line - from - 1) * code.step, size: code.size };
    const item = placed.items.find((one) => one.line === line);
    if (!item || item.to > item.from) return null;
    return { left: seen.rtl ? seen.column.right : seen.column.left, base: item.base, size: seen.size };
  }

  /** Is a point on the side of the page? */
  private onPage(x: number): boolean {
    const width = this.seen?.width ?? 1;
    const at = this.line.at() / 100;
    return this.line.rtl() ? x < width * (1 - at) : x > width * at;
  }

  private offsetAt(x: number, y: number): number {
    const { seen, placed, face, source } = this;
    if (!seen || !placed || !face) return 0;
    const typed = () => offsetNear(placed.items, source, x, y, face);
    if (!this.onPage(x)) return typed();
    for (const drawing of seen.drawn.values()) if (y >= drawing.top && y <= drawing.bottom) return typed();
    const index = wordNear(seen.words, x, y);
    const word = seen.words[index];
    const chunk = placed.chunks[placed.twins[index]];
    // Between two paragraphs, or on a line of its own that nothing shows.
    if (!word || !chunk || y > word.base + word.size * 1.4 || y < word.base - word.size * 1.8) return typed();
    for (let char = 0; char < chunk.at.length; char++) {
      const spot = charAt(seen, index, char, this.parts.stage);
      if (!spot) continue;
      const middle = (spot.left + spot.right) / 2;
      if (word.rtl ? x > middle : x < middle) return chunk.at[char];
    }
    return (chunk.at.at(-1) ?? chunk.from) + 1;
  }

  /** If neither side shows the caret, the line moves until the typed side does. */
  private reveal(): void {
    const { seen, placed, face, source } = this;
    const { box } = this.parts;
    if (!seen || !placed || !face || document.activeElement !== box) return;
    const here = caretAt(placed.items, source, box.selectionEnd, face);
    if (!here || !this.onPage(here.left)) return;
    const spot = this.pageCaret(box.selectionEnd);
    if (spot && this.onPage(spot.left - 2)) return;
    const along = this.line.rtl() ? seen.width - here.left : here.left;
    this.line.move(Math.min(98, ((along + here.item.size * 4) / seen.width) * 100), true);
  }

  private local(event: { clientX: number; clientY: number }): [number, number] {
    const { left, top } = this.parts.stage.getBoundingClientRect();
    return [event.clientX - left, event.clientY - top];
  }

  press(event: { clientX: number; clientY: number; detail: number; shiftKey: boolean }): void {
    if (!this.placed) return;
    void getEngine().catch(() => undefined);
    const { box } = this.parts;
    const offset = this.offsetAt(...this.local(event));
    box.focus({ preventScroll: true });
    this.goal = null;
    if (event.shiftKey) {
      this.stretch(offset);
      return;
    }
    let from = offset;
    let to = offset;
    if (event.detail === 2) {
      while (from > 0 && /[\p{L}\p{N}_'’]/u.test(this.source[from - 1])) from--;
      while (to < this.source.length && /[\p{L}\p{N}_'’]/u.test(this.source[to])) to++;
    } else if (event.detail > 2) {
      from = lineStartAt(this.source, offset);
      const end = this.source.indexOf("\n", offset);
      to = end === -1 ? this.source.length : end;
    }
    this.anchor = from;
    this.pressed = event.detail < 2;
    box.setSelectionRange(from, to);
    this.mark();
    this.reveal();
  }

  drag(event: { clientX: number; clientY: number }): void {
    if (this.pressed) this.stretch(this.offsetAt(...this.local(event)));
  }

  release(): void {
    this.pressed = false;
  }

  private stretch(offset: number): void {
    this.parts.box.setSelectionRange(Math.min(this.anchor, offset), Math.max(this.anchor, offset), offset < this.anchor ? "backward" : "forward");
    this.mark();
  }

  /** Ticks a box. The caret stays where it is, and the keyboard of a phone stays away. */
  tick(line: number): void {
    const edit = toggleTaskAtLine(this.source, line);
    const { selectionStart, selectionEnd } = this.parts.box;
    if (edit) this.text.put({ ...edit, selStart: selectionStart, selEnd: selectionEnd });
  }

  input(): void {
    this.source = this.parts.box.value;
    this.goal = null;
    // Before anything else, so that the text is kept even if the page closes now.
    this.reports.changed(this.source);
    void this.draw(true);
  }

  focus(): void {
    void getEngine().catch(() => undefined);
    this.mark();
    this.reveal();
  }

  blur(): void {
    this.mark();
  }

  key(event: KeyboardEvent): void {
    const { box } = this.parts;
    const state = { value: this.source, start: box.selectionStart, end: box.selectionEnd };
    const mod = event.ctrlKey || event.metaKey;
    const run = (edit: Edit | null) => {
      if (!edit) return;
      event.preventDefault();
      this.text.put(edit);
      this.mark();
    };
    if (event.isComposing) return;
    if ((event.key === "ArrowUp" || event.key === "ArrowDown") && !mod && !event.altKey) this.upDown(event);
    else if (event.key === "Enter" && !mod && !event.shiftKey) run(continueOnEnter(state));
    else if (event.key === "Escape") box.blur();
    else if (mod && !event.altKey && !event.shiftKey) {
      const key = event.key.toLowerCase();
      if (key === "b") run(toggleWrap(state, "**"));
      else if (key === "i") run(toggleWrap(state, "*"));
      else if (key === "e") run(toggleWrap(state, "`"));
      else if (key === "k") run(insertLink(state));
    } else if (/^(?:Arrow|Home|End|Page)/.test(event.key)) this.goal = null;
  }

  private upDown(event: KeyboardEvent): void {
    const { placed, face, source } = this;
    if (!placed || !face) return;
    const { box } = this.parts;
    const backward = box.selectionDirection === "backward";
    const head = backward ? box.selectionStart : box.selectionEnd;
    const fixed = backward ? box.selectionEnd : box.selectionStart;
    const here = caretAt(placed.items, source, head, face);
    if (!here) return;
    this.goal ??= here.left;
    const up = event.key === "ArrowUp";
    const next = lineUp(placed.items, source, head, this.goal, up, face);
    event.preventDefault();
    const offset = next ?? (up ? 0 : source.length);
    const goal = this.goal;
    if (event.shiftKey) {
      this.anchor = fixed;
      this.stretch(offset);
    } else {
      this.anchor = offset;
      box.setSelectionRange(offset, offset);
      this.mark();
    }
    this.reveal();
    this.goal = goal;
  }

  /** After a key has moved the caret. */
  moved(): void {
    this.mark();
    this.reveal();
  }
}
