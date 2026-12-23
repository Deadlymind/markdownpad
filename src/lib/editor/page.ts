import { Cell } from "@/lib/cell";
import { directionOf } from "@/lib/direction";
import type { Heading } from "@/lib/markdown/engine";
import type { PreviewTheme } from "@/lib/settings";
import type { ImageStore } from "@/lib/storage/images";

type Press = typeof import("./press");

export type Wish = { doc: string; text: string; language: string; look: PreviewTheme; dark: boolean; math: boolean; mermaid: boolean };

/** How long the page waits for the next key. A heavy page waits longer, in proportion to the time it takes. */
const SHORTEST = 30;
const LONGEST = 1500;
/** Whoever types without a pause sees the page follow after this time at the latest, or after ten times what it takes. */
const PATIENCE = 1500;
/** Blocks that scroll sideways when they are too wide, and then have to be reachable by keyboard. */
const WIDE = "pre, table, .md-math-block, .md-mermaid";

/** The printed side of the editor: sets the page anew a moment after the text has changed. */
export class PageView {
  readonly headings = new Cell<readonly Heading[]>([]);
  /** Counts up whenever something on the page may have moved. */
  readonly moved = new Cell(0);
  /** The chapter that has gone out at the top, null while the beginning is in sight, "" where there are no chapters. */
  readonly chapter = new Cell<string | null>(null);
  /** True when what makes the page could not be fetched. */
  readonly missing = new Cell(false);

  private readonly images: ImageStore;
  private body: HTMLElement | null = null;
  private frame: HTMLElement | null = null;
  private press: Press | null = null;
  private coming = false;
  private wish: Wish | null = null;
  private shown: Wish | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** How long the last page took. A heavy one is made less often. */
  private took = 8;
  /** Since when a change has been waiting to be shown. */
  private since: number | null = null;
  private round = 0;

  constructor(images: ImageStore) {
    this.images = images;
  }

  attach(frame: HTMLElement, body: HTMLElement): () => void {
    this.frame = frame;
    this.body = body;
    this.shown = null;
    const resized = new ResizeObserver(() => this.settle());
    resized.observe(body);
    let asked = 0;
    const scrolled = () => {
      cancelAnimationFrame(asked);
      asked = requestAnimationFrame(() => this.place());
    };
    frame.addEventListener("scroll", scrolled, { passive: true });
    if (this.wish) this.set();
    return () => {
      resized.disconnect();
      frame.removeEventListener("scroll", scrolled);
      cancelAnimationFrame(asked);
      // A page that was asked for is still made: the outline lives on its headings.
      this.body = this.frame = null;
    };
  }

  scroller(): HTMLElement | null {
    return this.frame;
  }

  content(): HTMLElement | null {
    return this.body;
  }

  /** Fetches what makes the page. Nobody has to wait for it to write. */
  prepare(): void {
    if (this.press || this.coming) return;
    this.coming = true;
    import("./press").then(
      (press) => {
        this.press = press;
        this.missing.set(false);
        this.set();
      },
      () => {
        this.coming = false;
        this.missing.set(true);
      },
    );
  }

  /** The headings of a text as it is at this moment. The page may still be behind it. */
  headingsOf(text: string): Heading[] | null {
    const { press, wish } = this;
    return press && wish ? press.renderMarkdown(text, wish).headings : null;
  }

  /** Asks for a page. Another document, or another look, comes at once; typing is given a moment. */
  show(wish: Wish): void {
    const before = this.wish;
    this.wish = wish;
    if (!before || before.doc !== wish.doc || before.text === wish.text) {
      this.set();
      return;
    }
    const now = performance.now();
    this.since ??= now;
    const pause = Math.min(LONGEST, Math.max(SHORTEST, this.took * 4));
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.set(), Math.max(0, Math.min(pause, this.since + Math.max(PATIENCE, this.took * 10) - now)));
  }

  private set(): void {
    const { wish, body, press } = this;
    clearTimeout(this.timer);
    this.since = null;
    if (!wish) return;
    if (!press) {
      this.prepare();
      return;
    }
    const start = performance.now();
    const result = press.renderMarkdown(wish.text, wish);
    this.headings.set(result.headings);
    if (body) {
      const { shown } = this;
      // Drawings have the colours of the theme they were made in, and error messages a language.
      const fresh = !shown || shown.doc !== wish.doc || shown.dark !== wish.dark || shown.look !== wish.look || shown.language !== wish.language;
      this.shown = wish;
      const held = this.stops(body).findIndex((stop) => stop === document.activeElement);
      press.patch(body, press.sanitizeHtml(result.html), fresh);
      // Whoever ticks a box by keyboard stays at that box.
      if (held !== -1 && !body.contains(document.activeElement)) this.stops(body)[held]?.focus({ preventScroll: true });
      body.dir = directionOf(wish.text, document.documentElement.dir === "rtl" ? "rtl" : "ltr");
      const round = ++this.round;
      void press.enhance(body, { images: this.images, imageMode: "object", mathOutput: "htmlAndMathml", look: wish.look, dark: wish.dark, interactive: true }).then(() => {
        if (round === this.round) this.settle();
      });
      if (fresh && shown?.doc !== wish.doc && this.frame) this.frame.scrollTop = 0;
      this.settle();
    }
    this.took = performance.now() - start;
    if (result.needsHighlighter)
      void press.loadHighlighter().then(
        () => this.set(),
        () => undefined,
      );
  }

  /** Everything on the page that can have the focus. */
  private stops(body: HTMLElement): HTMLElement[] {
    return [...body.querySelectorAll<HTMLElement>("a[href], input, summary, [tabindex]")];
  }

  private settle(): void {
    // Measured all at once, because every change in between would make the browser lay out the page again.
    const measured = [...(this.body?.querySelectorAll<HTMLElement>(WIDE) ?? [])].map((block) => ({ block, wide: block.scrollWidth > block.clientWidth + 1 }));
    for (const { block, wide } of measured) {
      if (wide === (block.tabIndex === 0)) continue;
      if (wide) block.tabIndex = 0;
      else block.removeAttribute("tabindex");
    }
    this.moved.set(this.moved.get() + 1);
    this.place();
  }

  /** Finds the chapter the upper edge of the page is in. */
  private place(): void {
    const { frame, body } = this;
    if (!frame || !body) return;
    const edge = frame.getBoundingClientRect().top + 4;
    const titles = body.querySelectorAll<HTMLElement>(":scope > :is(h1, h2)");
    // They stand one under the other, so halving finds the last one above the edge.
    let low = 0;
    let high = titles.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (titles[middle].getBoundingClientRect().bottom <= edge) low = middle + 1;
      else high = middle;
    }
    const last = low > 0 ? titles[low - 1] : undefined;
    const known = last && this.headings.get().find(({ slug }) => slug === last.id);
    this.chapter.set(last ? (known?.text ?? last.textContent ?? "") : frame.scrollTop > 40 ? "" : null);
  }

  /** Scrolls to an element of the page, inside the page. */
  goTo(id: string, smooth = false): void {
    this.body?.querySelector(`[id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "instant" });
  }
}
