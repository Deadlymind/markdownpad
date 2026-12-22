import { Cell } from "@/lib/cell";
import { directionOf } from "@/lib/direction";
import { type Heading, loadHighlighter, renderMarkdown } from "@/lib/markdown/engine";
import { enhance } from "@/lib/markdown/enhance";
import { patch } from "@/lib/markdown/patch";
import { sanitizeHtml } from "@/lib/markdown/sanitize";
import type { PreviewTheme } from "@/lib/settings";
import type { ImageStore } from "@/lib/storage/images";

export type Wish = { doc: string; text: string; language: string; look: PreviewTheme; dark: boolean; math: boolean; mermaid: boolean };

const SHORTEST = 30;
const LONGEST = 500;
/** Blocks that scroll sideways when they are too wide, and then have to be reachable by keyboard. */
const WIDE = "pre, table, .md-math-block, .md-mermaid";

/** The place inside the document that a link leads to, or null for every other link. */
export function insideLink(target: Element): string | null {
  const href = target.closest("a")?.getAttribute("href");
  if (!href?.startsWith("#")) return null;
  try {
    return decodeURIComponent(href.slice(1));
  } catch {
    // Not written the way addresses are: taken as it stands.
    return href.slice(1);
  }
}

/** The printed side of the editor: sets the page anew a moment after the text has changed. */
export class PageView {
  readonly headings = new Cell<readonly Heading[]>([]);
  /** Counts up whenever something on the page may have moved. */
  readonly moved = new Cell(0);

  private readonly images: ImageStore;
  private body: HTMLElement | null = null;
  private frame: HTMLElement | null = null;
  private wish: Wish | null = null;
  private shown: Wish | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** How long the last page took. A heavy one is made less often. */
  private took = 8;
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
    if (this.wish) this.set();
    return () => {
      resized.disconnect();
      clearTimeout(this.timer);
      this.body = this.frame = null;
    };
  }

  scroller(): HTMLElement | null {
    return this.frame;
  }

  content(): HTMLElement | null {
    return this.body;
  }

  /** Asks for a page. Another document, or another look, comes at once; typing is given a moment. */
  show(wish: Wish): void {
    const before = this.wish;
    this.wish = wish;
    clearTimeout(this.timer);
    if (!before || before.doc !== wish.doc || before.text === wish.text) this.set();
    else this.timer = setTimeout(() => this.set(), Math.min(LONGEST, Math.max(SHORTEST, this.took * 4)));
  }

  private set(): void {
    const { wish, body } = this;
    if (!wish) return;
    const start = performance.now();
    const result = renderMarkdown(wish.text, { math: wish.math, mermaid: wish.mermaid });
    this.headings.set(result.headings);
    if (body) {
      const { shown } = this;
      // Drawings have the colours of the theme they were made in, and error messages a language.
      const fresh = !shown || shown.doc !== wish.doc || shown.dark !== wish.dark || shown.look !== wish.look || shown.language !== wish.language;
      this.shown = wish;
      const held = this.stops(body).findIndex((stop) => stop === document.activeElement);
      patch(body, sanitizeHtml(result.html), fresh);
      // Whoever ticks a box by keyboard stays at that box.
      if (held !== -1 && !body.contains(document.activeElement)) this.stops(body)[held]?.focus({ preventScroll: true });
      body.dir = directionOf(wish.text, document.documentElement.dir === "rtl" ? "rtl" : "ltr");
      const round = ++this.round;
      void enhance(body, { images: this.images, imageMode: "object", mathOutput: "htmlAndMathml", look: wish.look, dark: wish.dark, interactive: true }).then(() => {
        if (round === this.round) this.settle();
      });
      if (fresh && shown?.doc !== wish.doc && this.frame) this.frame.scrollTop = 0;
      this.settle();
    }
    this.took = performance.now() - start;
    if (result.needsHighlighter)
      void loadHighlighter().then(
        () => this.set(),
        () => undefined,
      );
  }

  /** Everything on the page that can have the focus. */
  private stops(body: HTMLElement): HTMLElement[] {
    return [...body.querySelectorAll<HTMLElement>("a[href], input, summary, [tabindex]")];
  }

  private settle(): void {
    for (const block of this.body?.querySelectorAll<HTMLElement>(WIDE) ?? []) {
      const wide = block.scrollWidth > block.clientWidth + 1;
      if (wide !== (block.tabIndex === 0)) {
        if (wide) block.tabIndex = 0;
        else block.removeAttribute("tabindex");
      }
    }
    this.moved.set(this.moved.get() + 1);
  }

  /** Scrolls to an element of the page, inside the page. */
  goTo(id: string, smooth = false): void {
    this.body?.querySelector(`[id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "instant" });
  }
}
