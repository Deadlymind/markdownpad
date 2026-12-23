import { describe, expect, it } from "vitest";
import { loadHighlighter, renderMarkdown, renderSlides, slugify } from "./engine";
import { buildToc, findToc } from "./toc";

const options = { math: true, mermaid: true };
const html = (source: string, more = {}) => renderMarkdown(source, { ...options, ...more }).html;

describe("renderMarkdown", () => {
  it("remembers the source line of every block", () => {
    const places = [...html("# One\n\ntext\n\n- a\n- b").matchAll(/<(\w+)[^>]* data-line="(\d+)"/g)].map(([, tag, line]) => `${tag} ${line}`);
    expect(places).toEqual(["h1 0", "p 2", "ul 4", "li 4", "li 5"]);
  });

  it("turns tasks into named boxes", () => {
    const page = html("- [x] Write **it**\n- [ ] Read it");
    expect(page).toContain('checked aria-label="Write it"');
    expect(page).toContain('aria-label="Read it"');
    expect(page).toContain('class="contains-task-list"');
  });

  it("leaves prices alone and keeps formulas as they were typed", () => {
    expect(html("It costs $5 and $10.")).toContain("$5 and $10");
    expect(html("So $a<b$.")).toContain('<span class="md-math">a&lt;b</span>');
    expect(html("$$\nx^2\n$$")).toContain('<div class="md-math md-math-block" data-line="0">x^2</div>');
  });

  it("does not let dangerous links through", () => {
    expect(html("[a](javascript:alert(1)) [b](data:text/html,x)")).not.toContain("<a");
    expect(html("![a](data:image/png;base64,AAAA)")).toContain("<img");
  });

  it("gives equal headings different anchors", () => {
    expect(renderMarkdown("# Intro\n# Intro\n# Intro 1", options).headings.map(({ slug }) => slug)).toEqual(["intro", "intro-1", "intro-1-1"]);
    expect(slugify("  What's new? (2024) ")).toBe("whats-new-2024");
  });

  it("shows the front matter, or leaves it out, without moving a line", () => {
    const source = "---\ntitle: A & B\ntags:\n  - one\n  - two\n---\n# Head";
    expect(html(source)).toContain("<dt>title</dt><dd>A &amp; B</dd><dt>tags</dt><dd>one, two</dd>");
    const bare = html(source, { bodyOnly: true });
    expect(bare).not.toContain("title");
    expect(bare).toContain('<h1 data-line="6"');
  });

  it("puts footnotes last, in the order they are mentioned, with one number each", () => {
    const page = html("One[^b] two[^a] three[^b] four^[Said *here*.]\n\n[^a]: First\n[^b]: Second\n\n    with more\n[^c]: Nobody asks");
    expect([...page.matchAll(/id="fnref([\d:]+)">(\[[^\]]+\])/g)].map(([, id, words]) => `${id} ${words}`)).toEqual(["1 [1]", "2 [2]", "1:1 [1]", "3 [3]"]);
    const notes = [...page.matchAll(/<li id="fn(\d)"[^>]*>([\s\S]*?)<\/li>/g)].map(([, id, words]) => `${id} ${words.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()}`);
    expect(notes).toEqual(["1 Second with more \u21a9\ufe0e \u21a9\ufe0e", "2 First \u21a9\ufe0e", "3 Said here. \u21a9\ufe0e"]);
    expect(page).toContain('<p data-line="5">with more <a href="#fnref1" class="footnote-backref">');
    expect(page).not.toContain("Nobody");
  });

  it("sets a thousand footnotes in a moment", () => {
    const many = Array.from({ length: 1000 }, (_, at) => `Line ${at}[^${at}] of a long *text*.\n\n[^${at}]: Note ${at}\n`).join("\n");
    const start = performance.now();
    expect(html(many).split("footnote-item").length - 1).toBe(1000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it("asks for the highlighter once and then uses it", async () => {
    const source = "```js\nconst a = 1;\n```";
    expect(renderMarkdown(source, options).needsHighlighter).toBe(true);
    await loadHighlighter();
    const result = renderMarkdown(source, options);
    expect(result.needsHighlighter).toBe(false);
    expect(result.html).toContain('<span class="hljs-keyword">const</span>');
  });
});

describe("renderSlides", () => {
  it("starts a slide at every row of dashes, and only there", () => {
    const { slides } = renderSlides("# One\n\nHello\n\n---\n\n## Two\n\n- a\n- b\n\n---\n\n---\n\n***\n\nThree [link]\n\n> ---\n\n[link]: https://x.y", options);
    expect(slides.map(({ title, cover, line }) => [title, cover, line])).toEqual([
      ["One", true, 0],
      ["Two", false, 6],
      ["Three link", false, 15],
    ]);
    expect(slides[2].html).toContain('<a href="https://x.y">link</a>');
  });

  it("does not take the front matter for a slide", () => {
    expect(renderSlides("---\ntitle: x\n---\n\n# One", options).slides).toHaveLength(1);
  });

  it("does not split at the underline of a heading or in code", () => {
    expect(renderSlides("Heading\n---\n\n```\n---\n```", options).slides).toHaveLength(1);
  });

  it("puts every footnote under the slide that mentions it first", () => {
    const { slides } = renderSlides("One[^a]\n\n---\n\nTwo[^b], and again[^a]\n\n---\n\nThree\n\n[^a]: First, see[^c]\n\n[^b]: Second\n\n[^c]: Third", options);
    const notes = slides.map(({ html }) => [...html.matchAll(/<li id="fn(\d+)" value="(\d+)"[^>]*>\s*<p[^>]*>([^<]+)/g)].map(([, id, value, text]) => `${id} ${value} ${text.trim()}`));
    expect(notes).toEqual([["1 1 First, see", "3 3 Third"], ["2 2 Second"], []]);
    expect(slides.map(({ html }) => html.split("footnotes-list").length - 1)).toEqual([1, 1, 0]);
  });

  it("has nothing to show for an empty document", () => {
    expect(renderSlides("", options).slides).toEqual([]);
  });
});

describe("the table of contents", () => {
  it("leaves the title out, nests the rest and can be found again", () => {
    const toc = buildToc(renderMarkdown("# Title\n## One\n### Two *deep*\n## [Three]", options).headings);
    expect(toc.split("\n").slice(1, -1)).toEqual(["- [One](#one)", "  - [Two deep](#two-deep)", "- [\\[Three\\]](#three)"]);
    const source = `Text\n\n${toc}\n\nmore`;
    const found = findToc(source);
    expect(found && source.slice(found.from, found.to)).toBe(toc);
  });
});
