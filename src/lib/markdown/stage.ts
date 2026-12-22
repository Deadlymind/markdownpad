import { frontMatterEnd } from "@/lib/live/signs";
import type { PreviewTheme } from "@/lib/settings";
import type { ImageStore } from "@/lib/storage/images";
import { finishedSlides, type FinishedSlide } from "./export";

/** Slides on this page: the same ones the exported file shows, made smaller by the same steps. */

export const STAGE = { width: 1280, height: 720 } as const;

const STEP = 0.04;
/** Below about a third of its size, type is no longer for reading. */
const STEPS = 17;

/** The first of `count` steps that fits, found by halving. What fits at one step fits at every later one. */
export function firstFit(count: number, fits: (step: number) => boolean): number {
  let low = 0;
  let high = count - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (fits(middle)) high = middle;
    else low = middle + 1;
  }
  return low;
}

/** Makes the type on a stage as much smaller as it takes for everything to be on it. */
export function fitStage(stage: HTMLElement): void {
  const body = stage.firstElementChild;
  if (!(body instanceof HTMLElement)) return;
  const style = getComputedStyle(stage);
  const room = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const set = (step: number) => body.style.setProperty("--fit", (1 - step * STEP).toFixed(2));
  const step = firstFit(STEPS, (one) => {
    set(one);
    return body.offsetHeight <= room && body.scrollWidth <= body.clientWidth;
  });
  set(step);
}

export type Look = { theme: PreviewTheme; math: boolean; mermaid: boolean; images: ImageStore };

export const slidesHere = (source: string, look: Look): Promise<FinishedSlide[]> => finishedSlides(source, { ...look, here: true });

/** The slide a line of the text belongs to. */
export function slideAt(slides: readonly Pick<FinishedSlide, "line">[], line: number): number {
  const after = slides.findIndex((slide) => slide.line > line);
  return Math.max(0, (after === -1 ? slides.length : after) - 1);
}

/** Puts three dashes in front of every heading of the highest level that comes more than once. */
export function cutAtHeadings(source: string, headings: readonly { level: number; line: number }[]): string {
  const levels = [1, 2, 3, 4, 5, 6].map((level) => headings.filter((heading) => heading.level === level).length);
  const level = levels.findIndex((count) => count > 1) + 1;
  const cuts = new Set(headings.filter((heading) => heading.level <= (level || 6)).map(({ line }) => line));
  const lines = source.split("\n");
  const front = frontMatterEnd(lines);
  const first = lines.findIndex((line, index) => (front === 0 || index > front) && line.trim() !== "");
  const out: string[] = [];
  lines.forEach((line, index) => {
    if (cuts.has(index) && index > first) {
      if (out.at(-1)?.trim()) out.push("");
      out.push("---", "");
    }
    out.push(line);
  });
  return out.join("\n");
}
