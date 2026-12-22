import { describe, expect, it } from "vitest";
import { begin, DIVIDER, frontMatterEnd, type Kind, readLine, readSource, verbatim } from "./signs";

const marks: Record<Kind, string> = { text: "", sign: "‹", address: "{", code: "`", aside: "~" };
const show = (line: string, next = "") =>
  readLine(line, begin, next)
    .pieces.map(({ from, to, kind }) => marks[kind] + line.slice(from, to))
    .join("·");

describe("readLine", () => {
  it.each([
    ["# Plain text becomes", "‹#· Plain text becomes"],
    ["## Title ##", "‹##· Title·‹ ##"],
    ["a **bold** word", "a ·‹**·bold·‹**· word"],
    ["***both***", "‹***·both·‹***"],
    ["~~gone~~ ~one~", "‹~~·gone·‹~~· ~one~"],
    ["[the spec](https://commonmark.org) now", "‹[·the spec·‹](·{https://commonmark.org·‹)· now"],
    ["- [x] Done **here**", "‹-· ·‹[x]· Done ·‹**·here·‹**"],
    ["> - quoted *item*", "‹>· ·‹-· quoted ·‹*·item·‹*"],
    ["```ts", "‹```·{ts"],
    ["$x^2$ and $5 and $10", "‹$·`x^2·‹$· and $5 and $10"],
    ["text[^1] here", "text·‹[^1]· here"],
    ["\\*not\\*", "‹\\·*not·‹\\·*"],
    ["`` a ` b ``", "‹``·` a ` b ·‹``"],
    ["word**bold**word", "word·‹**·bold·‹**·word"],
  ])("tells the signs of %s from its words", (line, expected) => {
    expect(show(line)).toBe(expected);
  });

  it.each(["2 * 3 * 4", "snake_case_name", "5 | 6 is no table", "c **a **b"])("leaves %s alone", (line) => {
    expect(show(line)).toBe(line);
  });

  it("sees a table by the row below it", () => {
    expect(show("a | b", "--- | ---")).toBe("a ·‹|· b");
  });

  it("knows a pipe inside code from one between cells", () => {
    expect(show("| a | `c \\| d` |", "| - | - |")).toBe("‹|· a ·‹|· ·‹`·`c \\| d·‹`· ·‹|");
  });
});

describe("a whole document", () => {
  it("covers every character of every line exactly once", () => {
    const source = "---\ntitle: x\n---\n\n# One **two**\n\n```js\nlet a = `b`;\n```\n\n<!-- a\nb -->\n| a | b |\n| - | - |\n| *c* | $d$ |\n\n$$\nx^2\n$$\nlast [link](to)";
    const lines = source.split("\n");
    readSource(source).forEach((pieces, index) => {
      let at = 0;
      for (const { from, to } of pieces) {
        expect(from).toBe(at);
        expect(to).toBeGreaterThan(from);
        at = to;
      }
      expect(at).toBe(lines[index].length);
    });
  });

  it("finds what is taken word for word", () => {
    expect(verbatim("---\ntitle: a\n---\n\n# x\n\n$$\na\n$$\n\n```js\nb\n\nc\n```\n\n$$ x $$\n\n```\nopen")).toEqual([
      { from: 0, to: 3, kind: "front" },
      { from: 6, to: 9, kind: "maths" },
      { from: 10, to: 15, kind: "code" },
      { from: 16, to: 17, kind: "maths" },
      { from: 18, to: 20, kind: "code" },
    ]);
  });

  it("does not mistake a rule for front matter", () => {
    expect(frontMatterEnd("---\ntitle: x\ntags:\n  - a\n---\nhi".split("\n"))).toBe(4);
    expect(frontMatterEnd("---\nhello there\n---".split("\n"))).toBe(0);
    expect(frontMatterEnd("---\n\n---".split("\n"))).toBe(0);
  });

  it("knows the row that makes a table", () => {
    expect(DIVIDER.test("--- | ---")).toBe(true);
    expect(DIVIDER.test("| :-: |")).toBe(true);
    expect(DIVIDER.test("---")).toBe(false);
    expect(DIVIDER.test("| a | b |")).toBe(false);
  });
});
