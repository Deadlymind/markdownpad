import { describe, expect, it } from "vitest";
import { renderMarkdown, renderSlides } from "./markdown/engine";
import { sampleText } from "./markdown/sample";
import { templates } from "./templates";
import { deriveTitle } from "./title";

const options = { math: true, mermaid: true };

describe("templates", () => {
  for (const { id, make } of templates) {
    it(`${id} gives the document a title and leaves no sign on the page`, () => {
      const text = make();
      expect(deriveTitle(text)).not.toBe("Untitled");
      const page = renderMarkdown(text, options).html.replace(/<pre[\s\S]*?<\/pre>/g, "").replace(/<[^>]*>/g, "");
      expect(page).not.toMatch(/\*\*|^#|\| ---|\[ \]/m);
    });
  }

  it("has slides that are slides", () => {
    const deck = templates.find(({ id }) => id === "slides");
    expect(renderSlides(deck?.make() ?? "", options).slides).toHaveLength(4);
  });
});

describe("the sample", () => {
  it("uses every kind of block once", () => {
    const { html, headings } = renderMarkdown(sampleText(), options);
    for (const part of ["<table>", "task-list-item", "md-mermaid", "md-math-block", "<blockquote", "language-js", "footnote-ref", "attachment:sample-committee"]) expect(html).toContain(part);
    expect(headings.filter(({ level }) => level === 1)).toHaveLength(1);
  });

  it("is also a set of slides", () => {
    expect(renderSlides(sampleText(), options).slides.length).toBeGreaterThan(3);
  });
});
