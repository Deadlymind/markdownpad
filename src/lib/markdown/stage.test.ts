import { describe, expect, it } from "vitest";
import { renderMarkdown, renderSlides } from "./engine";
import { firstFit } from "./fit";
import { cutAtHeadings, slideAt } from "./stage";

const reading = { math: true, mermaid: true };
const cut = (source: string) => cutAtHeadings(source, renderMarkdown(source, reading).headings);

describe("firstFit", () => {
  it("finds the first step that fits without trying them all", () => {
    for (let first = 0; first < 17; first++) {
      let asked = 0;
      const fits = (step: number) => {
        asked++;
        return step >= first;
      };
      expect(firstFit(17, fits)).toBe(first);
      expect(asked).toBeLessThanOrEqual(5);
    }
  });

  it("ends at the last step when nothing fits", () => {
    expect(firstFit(17, () => false)).toBe(16);
  });
});

describe("slideAt", () => {
  it("knows which slide a line belongs to", () => {
    const slides = [{ line: 2 }, { line: 6 }, { line: 9 }];
    expect([0, 2, 5, 6, 8, 40].map((line) => slideAt(slides, line))).toEqual([0, 0, 0, 1, 1, 2]);
    expect(slideAt([], 3)).toBe(0);
  });
});

describe("cutAtHeadings", () => {
  it("starts a slide at every heading of the level that carries the text", () => {
    const made = cut("# Talk\n\nHello.\n\n## One\n\ntext\n### Detail\n\nmore\n## Two\n\nend");
    expect(made).toBe("# Talk\n\nHello.\n\n---\n\n## One\n\ntext\n### Detail\n\nmore\n\n---\n\n## Two\n\nend");
    expect(renderSlides(made, reading).slides.map(({ title }) => title)).toEqual(["Talk", "One", "Two"]);
  });

  it("leaves the front matter and headings in code alone", () => {
    const source = "---\ntitle: x\n---\n\n# A\n\n```sh\n# not a heading\n```\n\n# B";
    expect(cut(source)).toBe(source.replace("# B", "---\n\n# B"));
    expect(renderSlides(cut(source), reading).slides).toHaveLength(2);
  });

  it("does not turn a line of text into a heading", () => {
    expect(cut("## A\ntext\n## B")).toBe("## A\ntext\n\n---\n\n## B");
  });
});
