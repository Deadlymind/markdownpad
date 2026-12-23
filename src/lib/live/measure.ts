import type { Face, Rect, Seen, Word } from "./place";
import { wordsOf } from "./twins";

/** Reads from a typeset page where its words, cells, rules and drawings stand. */

type Spot = { node: Text; at: number };

export type Look = Seen & {
  /** For every word, where each of its characters is in the document. */
  spots: Spot[][];
};

/** What a font reaches above and below the baseline, for a size of 1. */
type Reach = { up: number; down: number };

let pen: CanvasRenderingContext2D | null = null;
const context = (): CanvasRenderingContext2D => {
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) throw new Error("This browser cannot measure text");
  return pen;
};

const reaches = new Map<string, Reach>();
function reachOf(font: string): Reach {
  let reach = reaches.get(font);
  if (!reach) {
    const drawing = context();
    drawing.font = font.replace("%", "100px");
    const { fontBoundingBoxAscent, fontBoundingBoxDescent } = drawing.measureText("x");
    reach = { up: fontBoundingBoxAscent / 100, down: fontBoundingBoxDescent / 100 };
    reaches.set(font, reach);
  }
  return reach;
}

const fontOf = (style: CSSStyleDeclaration) => `${style.fontStyle} ${style.fontWeight} % ${style.fontFamily}`;

/** Forget what was measured with a typeface that had not arrived yet. */
export function forgetFonts(): void {
  reaches.clear();
}

export type Typewriter = Face & {
  /** From the top of a line box as high as the type to its baseline, for a size of 1. */
  drop: number;
};

/** The typed side's typeface. `tracking` is the letter spacing in ems. */
export function typewriter(family: string, tracking: number): Typewriter {
  const { up, down } = reachOf(`normal 400 % ${family}`);
  const widths = [new Map<string, number>(), new Map<string, number>()];
  return {
    drop: (1 - up - down) / 2 + up,
    width(text, size, code = false) {
      const known = widths[code ? 1 : 0];
      let width = known.get(text);
      if (width === undefined) {
        const drawing = context();
        drawing.font = `400 100px ${family}`;
        // Letters that join, such as the Arabic ones, are never set closer. The browser knows which ones it leaves alone.
        const spaced = "letterSpacing" in drawing;
        if (spaced) drawing.letterSpacing = `${code ? 0 : tracking * 100}px`;
        width = drawing.measureText(text).width / 100 + (spaced || code ? 0 : tracking * text.length);
        if (spaced) drawing.letterSpacing = "0px";
        if (known.size > 4000) known.clear();
        known.set(text, width);
      }
      return size * width;
    },
  };
}

const BLOCKS = "p,li,h1,h2,h3,h4,h5,h6,.md-h1,td,th,dt,dd,pre,summary,blockquote,div,section";
const SKIPPED = ".md-math,.md-mermaid,.footnote-ref,.footnote-backref,svg,script,style";

/** Looks at `page`, in pixels from the top left corner of `stage`. */
export function look(page: HTMLElement, stage: HTMLElement): Look {
  const origin = stage.getBoundingClientRect();
  const local = (rect: { left: number; right: number; top: number; bottom: number }): Rect => ({
    left: rect.left - origin.left,
    right: rect.right - origin.left,
    top: rect.top - origin.top,
    bottom: rect.bottom - origin.top,
  });
  const styles = new Map<Element, CSSStyleDeclaration>();
  const styleOf = (element: Element) => {
    let style = styles.get(element);
    if (!style) {
      style = getComputedStyle(element);
      styles.set(element, style);
    }
    return style;
  };

  // All text of the page as one string, with a break wherever a block ends.
  let text = "";
  const all: (Spot | null)[] = [];
  let block: Element | null = null;
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (node) => (node instanceof Element ? (node.matches(SKIPPED) ? NodeFilter.FILTER_REJECT : node.nodeName === "BR" ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) : NodeFilter.FILTER_ACCEPT),
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement?.closest(BLOCKS) ?? null;
    if (parent !== block || !(node instanceof Text)) {
      text += "\n";
      all.push(null);
      block = parent;
    }
    if (!(node instanceof Text)) continue;
    text += node.data;
    for (let at = 0; at < node.data.length; at++) all.push({ node, at });
  }

  const words: Word[] = [];
  const spots: Spot[][] = [];
  const range = document.createRange();
  for (const { from, to } of wordsOf(text)) {
    const own = all.slice(from, to).filter((spot) => spot !== null);
    const first = own[0];
    const last = own[own.length - 1];
    const parent = first?.node.parentElement;
    if (!first || !last || !parent) continue;
    range.setStart(first.node, first.at);
    range.setEnd(last.node, last.at + 1);
    // A long word can be broken over two lines: its beginning counts.
    const rects = [...range.getClientRects()].filter((rect) => rect.width > 0);
    if (rects.length === 0) continue;
    const line = rects.filter((rect) => Math.abs(rect.top - rects[0].top) < rects[0].height / 2);
    const box = local({ left: Math.min(...line.map((rect) => rect.left)), right: Math.max(...line.map((rect) => rect.right)), top: rects[0].top, bottom: rects[0].bottom });
    const style = styleOf(parent);
    const size = Number.parseFloat(style.fontSize);
    const reach = reachOf(fontOf(style));
    words.push({
      text: text.slice(from, to),
      left: box.left,
      right: box.right,
      // The box of a piece of text is as high as its typeface, whatever the line height is.
      base: (box.top + box.bottom) / 2 + ((reach.up - reach.down) / 2) * size,
      size,
      code: parent.closest("code,kbd,samp") !== null,
      rtl: style.direction === "rtl",
    });
    spots.push(own);
  }

  const lineOf = (element: Element) => Number((element as HTMLElement).dataset.line);
  const cells = new Map<number, Rect[]>();
  for (const row of page.querySelectorAll("tr[data-line]")) {
    cells.set(
      lineOf(row),
      [...row.children].map((cell) => {
        const style = styleOf(cell);
        const box = local(cell.getBoundingClientRect());
        return { ...box, left: box.left + Number.parseFloat(style.paddingLeft), right: box.right - Number.parseFloat(style.paddingRight) };
      }),
    );
  }
  const rules = new Map<number, Rect>();
  for (const rule of page.querySelectorAll("hr[data-line]")) rules.set(lineOf(rule), local(rule.getBoundingClientRect()));
  const code: Map<number, { left: number; base: number; step: number; size: number }> = new Map();
  for (const pre of page.querySelectorAll("pre[data-line]")) {
    const inner = pre.querySelector("code") ?? pre;
    const style = styleOf(inner);
    const size = Number.parseFloat(style.fontSize);
    const step = Number.parseFloat(style.lineHeight) || size * 1.5;
    const { up, down } = reachOf(fontOf(style));
    const box = styleOf(pre);
    const frame = local(pre.getBoundingClientRect());
    const top = frame.top + Number.parseFloat(box.paddingTop) + Number.parseFloat(box.borderTopWidth);
    code.set(lineOf(pre), {
      left: frame.left + Number.parseFloat(box.paddingLeft) + Number.parseFloat(box.borderLeftWidth) - pre.scrollLeft,
      base: top + step / 2 + ((up - down) / 2) * size,
      step,
      size,
    });
  }
  const drawn = new Map<number, Rect & { maths: boolean }>();
  for (const drawing of page.querySelectorAll(".md-math-block[data-line], .md-mermaid[data-line]")) {
    drawn.set(lineOf(drawing), { ...local(drawing.getBoundingClientRect()), maths: drawing.classList.contains("md-math-block") });
  }

  const style = styleOf(page);
  // The column is where paragraphs stand; without one, the page inside its padding.
  const paragraph = page.querySelector(":scope > :is(p, ul, ol, table, h2, h3)");
  const frame = local(page.getBoundingClientRect());
  const column = paragraph ? local(paragraph.getBoundingClientRect()) : { left: frame.left + Number.parseFloat(style.paddingLeft), right: frame.right - Number.parseFloat(style.paddingRight) };
  return {
    words,
    spots,
    cells,
    rules,
    code,
    drawn,
    column: { left: column.left, right: column.right },
    size: Number.parseFloat(style.fontSize),
    width: origin.width,
    rtl: style.direction === "rtl",
  };
}

/** Where one character of a word stands. */
export function charAt(seen: Look, word: number, char: number, stage: HTMLElement): { left: number; right: number } | null {
  const spot = seen.spots[word]?.[char];
  if (!spot || spot.at >= spot.node.data.length) return null;
  const range = document.createRange();
  range.setStart(spot.node, spot.at);
  range.setEnd(spot.node, spot.at + 1);
  const rect = range.getBoundingClientRect();
  const { left } = stage.getBoundingClientRect();
  return { left: rect.left - left, right: rect.right - left };
}

/** The word nearest to a point, or -1 on an empty page. */
export function wordNear(words: readonly Word[], x: number, y: number): number {
  let best = -1;
  let least = Number.POSITIVE_INFINITY;
  words.forEach((word, index) => {
    const top = word.base - word.size;
    const bottom = word.base + word.size * 0.45;
    const down = y < top ? top - y : y > bottom ? y - bottom : 0;
    const across = x < word.left ? word.left - x : x > word.right ? x - word.right : 0;
    const distance = down * 1000 + across;
    if (distance < least) {
      least = distance;
      best = index;
    }
  });
  return best;
}
