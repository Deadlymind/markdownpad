import type { PageView } from "./page";
import type { Writer } from "./writer";

/**
 * Keeps both sides of the editor at the same place in the document. Every block of the page knows
 * the line it was made from, and the typed side knows where each line stands, so a place on one
 * side can be found on the other. Only the side someone is using moves the other one.
 */

type Anchor = { line: number; y: number };
export type Side = "typed" | "page";

/** The place that counts is a little below the edge, where the eye is. */
const EYE = 24;

/**
 * The last of `count` places that is not beyond `value`. Places have to be in order. Only a few of
 * them are asked for, so a long document does not have to be measured from end to end.
 */
export function lastBelow(count: number, placeOf: (index: number) => number, value: number): number {
  let low = 0;
  let high = count - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (placeOf(middle) <= value) low = middle;
    else high = middle - 1;
  }
  return Math.max(0, low);
}

/** Follows a line drawn from point to point. Points have to be in order. */
export function along(points: readonly { from: number; to: number }[], value: number): number {
  if (points.length === 0) return 0;
  const at = Math.min(
    lastBelow(points.length, (index) => points[index].from, value),
    Math.max(0, points.length - 2),
  );
  const a = points[at];
  const b = points[at + 1] ?? a;
  const share = b.from > a.from ? Math.min(1, Math.max(0, (value - a.from) / (b.from - a.from))) : 0;
  return a.to + share * (b.to - a.to);
}

export class Sync {
  private readonly writer: Writer;
  private readonly page: PageView;
  private side: Side = "typed";
  private on = false;
  private anchors: Anchor[] | null = null;
  private frame = 0;

  constructor(writer: Writer, page: PageView) {
    this.writer = writer;
    this.page = page;
  }

  start(): () => void {
    const typed = this.writer.scroller();
    const printed = this.page.scroller();
    if (!typed || !printed) return () => undefined;
    const uses = (side: Side) => () => {
      this.side = side;
    };
    const events = ["pointerenter", "pointerdown", "touchstart", "wheel", "keydown", "focusin"] as const;
    const useTyped = uses("typed");
    const usePage = uses("page");
    for (const name of events) {
      typed.addEventListener(name, useTyped, { passive: true });
      printed.addEventListener(name, usePage, { passive: true });
    }
    const scrolled = (side: Side) => () => {
      if (this.on && this.side === side) this.later();
    };
    const typedMoved = scrolled("typed");
    const pageMoved = scrolled("page");
    typed.addEventListener("scroll", typedMoved, { passive: true });
    printed.addEventListener("scroll", pageMoved, { passive: true });
    // While someone writes, the page follows. While someone reads, it stays where it is.
    const follow = () => {
      if (this.on && this.side === "typed") this.later();
    };
    const offs = [
      this.writer.moved.watch(follow),
      this.page.moved.watch(() => {
        this.anchors = null;
        follow();
      }),
    ];
    return () => {
      for (const off of offs) off();
      cancelAnimationFrame(this.frame);
      for (const name of events) {
        typed.removeEventListener(name, useTyped);
        printed.removeEventListener(name, usePage);
      }
      typed.removeEventListener("scroll", typedMoved);
      printed.removeEventListener("scroll", pageMoved);
    };
  }

  setOn(on: boolean): void {
    this.on = on;
    this.anchors = null;
    if (on) this.later();
  }

  use(side: Side): void {
    this.side = side;
  }

  private later(): void {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.move());
  }

  /** Where the blocks of the page are. They are measured when the page has changed, not with every key. */
  private measure(lines: number): Anchor[] {
    const list = (this.anchors ??= this.blocks());
    // The page is a moment behind the text, which may have more lines by now.
    list[list.length - 1].line = Math.max((list[list.length - 2]?.line ?? -1) + 1, lines);
    return list;
  }

  private blocks(): Anchor[] {
    const frame = this.page.scroller();
    const body = this.page.content();
    if (!frame || !body) return [{ line: 0, y: 0 }];
    const list: Anchor[] = [];
    const base = frame.getBoundingClientRect().top - frame.scrollTop;
    let last: Anchor = { line: -1, y: -1 };
    for (const block of body.querySelectorAll<HTMLElement>("[data-line]")) {
      const line = Number(block.dataset.line);
      const y = block.getBoundingClientRect().top - base;
      if (line > last.line && y > last.y) {
        last = { line, y };
        list.push(last);
      }
    }
    if (list.length === 0 || list[0].line > 0) list.unshift({ line: 0, y: 0 });
    list.push({ line: last.line + 1, y: Math.max(last.y + 1, body.getBoundingClientRect().bottom - base) });
    return list;
  }

  private move(): void {
    const typed = this.writer.scroller();
    const printed = this.page.scroller();
    if (!typed || !printed || typed.clientHeight === 0 || printed.clientHeight === 0) return;
    const [from, to] = this.side === "typed" ? [typed, printed] : [printed, typed];
    if (from.scrollTop <= 1) {
      to.scrollTop = 0;
      return;
    }
    const lines = this.writer.count();
    const topOf = this.writer.places();
    const anchors = this.measure(lines);
    /** Where a line begins and how tall it is. */
    const placed = (at: number) => {
      const top = topOf(at);
      return { top, height: at + 1 < lines ? topOf(at + 1) - top : this.writer.lineHeight() };
    };
    if (this.side === "typed") {
      const at = lastBelow(lines, topOf, from.scrollTop + EYE);
      const { top, height } = placed(at);
      const line = at + Math.min(1, Math.max(0, (from.scrollTop + EYE - top) / Math.max(1, height)));
      to.scrollTop =
        along(
          anchors.map((anchor) => ({ from: anchor.line, to: anchor.y })),
          line,
        ) - EYE;
    } else {
      const line = along(
        anchors.map((anchor) => ({ from: anchor.y, to: anchor.line })),
        from.scrollTop + EYE,
      );
      const at = Math.max(0, Math.min(lines - 1, Math.floor(line)));
      const { top, height } = placed(at);
      to.scrollTop = top + (line - at) * height - EYE;
    }
  }
}
