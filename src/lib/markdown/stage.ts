import { frontMatterEnd } from "@/lib/live/signs";
import type { PreviewTheme } from "@/lib/settings";
import type { ImageStore } from "@/lib/storage/images";
import { finishedSlides, type FinishedSlide } from "./export";

/** Slides on this page: the same ones the exported file shows, made smaller by the same steps. */

export const STAGE = { width: 1280, height: 720 } as const;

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
