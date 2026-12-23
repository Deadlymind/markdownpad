import { describe, expect, it } from "vitest";
import { computeStats, formatCount, formatReadingTime } from "./stats";

const words = (source: string) => computeStats(source).words;

describe("computeStats", () => {
  it.each([
    // Counted with a finger on the page.
    ["# Two words\n\n- [x] **three** more [words](https://example.org/a/b/c)\n", 5],
    ["| a | b |\n| --- | :-: |\n| c | d |\n", 4],
    ["un**believ**able, one<br>two", 3],
    ["isn't it well-known, and/or 1,513 times snake_case_name?", 7],
    ["Read https://example.org/a/b?c=d&e=f, or <https://example.org>.", 4],
    ["AT&amp;T&nbsp;here", 3],
    // A note is read like everything else. The number that leads there is not a word.
    ["A word.[^1]\n\n[^1]: Two words more.\n", 5],
    // Nobody reads these.
    ["![A picture of two geese](attachment:x1)\n<!-- not\nthis -->\n[a]: https://example.org \"nor that\"\n", 0],
    ["---\ntitle: Not on paper\n---\n\nOnly this", 2],
    ["With $n$ members:\n\n$$\n\\frac{a}{b}\n$$\n\n$$ x + y $$\n", 2],
    ["```mermaid\nflowchart LR\n  A[One] --> B[Two]\n```\n\nDone", 1],
    ["```math\n\\binom{n}{2}\n```", 0],
    // Code is.
    ["```js\nlet a = 1;\n```\nand `b`", 5],
  ])("counts in %j %i words", (source, expected) => {
    expect(words(source)).toBe(expected);
  });

  it("finds the words of a language that writes them without spaces, in a long text as in a short one", () => {
    const sentence = "今日は天気がいいですね。";
    const found = words(sentence);
    expect(found).toBeGreaterThan(3);
    expect(found).toBeLessThan(10);
    expect(words(`${sentence}\n`.repeat(20_000))).toBe(found * 20_000);
    // Two words of three signs each, on both sides of a Latin one.
    expect(words("สวัสดี")).toBe(1);
    expect(words("हिन्दी की किताब")).toBe(3);
  });

  it("counts an emoji as one character, and nothing in an empty text", () => {
    expect(computeStats("ab🎺").characters).toBe(3);
    expect(computeStats("")).toEqual({ words: 0, characters: 0, lines: 0, readingMinutes: 0 });
  });

  it("gives a short text a minute, and a long one what it takes", () => {
    expect(computeStats("Once.").readingMinutes).toBe(1);
    expect(computeStats("word ".repeat(2300)).readingMinutes).toBe(10);
    expect(words("isn't it well-known ".repeat(20_000))).toBe(60_000);
  });

  // Each of these once held the page for seconds.
  it.each([
    ["empty lines", "\n".repeat(20_000)],
    ["open brackets", `${"[".repeat(50_000)}]`],
    ["open addresses", "[a](".repeat(50_000)],
    ["open tags", "<a".repeat(50_000)],
    ["open comments", "<!--".repeat(50_000)],
    ["stars", "a* ".repeat(50_000)],
    ["spaces", `x${" ".repeat(50_000)}|`],
  ])("does not stumble over 50,000 %s", (_, source) => {
    const start = performance.now();
    computeStats(source);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe("the words for it", () => {
  it("knows one from many, and hours from minutes", () => {
    expect(formatCount(1, "{count} word", "{count} words")).toBe("1 word");
    expect(formatCount(1513, "{count} character", "{count} characters")).toBe("1,513 characters");
    expect([1, 59, 60, 95].map(formatReadingTime)).toEqual(["1 min read", "59 min read", "1 h read", "1 h 35 min read"]);
  });
});
