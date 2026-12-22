import { describe, expect, it } from "vitest";
import { computeStats, formatCount, formatReadingTime } from "./stats";

describe("computeStats", () => {
  it("counts what a reader sees, not the signs", () => {
    expect(computeStats("# Two words\n\n- [x] **three** more [words](https://example.org/a/b/c)\n", "en").words).toBe(5);
    expect(computeStats("![A picture of two geese](attachment:x1)\n<!-- not this -->\n", "en").words).toBe(5);
    expect(computeStats("| a | b |\n| --- | :-: |\n| c | d |\n", "en").words).toBe(4);
  });

  it("finds the words of a language that writes them without spaces", () => {
    const { words } = computeStats("今日は天気がいいですね。", "ja");
    expect(words).toBeGreaterThan(3);
    expect(words).toBeLessThan(10);
  });

  it("counts an emoji as one character, and nothing in an empty text", () => {
    expect(computeStats("ab🎺", "en").characters).toBe(3);
    expect(computeStats("", "en")).toEqual({ words: 0, characters: 0, lines: 0, readingMinutes: 0 });
  });

  it("gives a short text a minute, and a long one what it takes", () => {
    expect(computeStats("Once.", "en").readingMinutes).toBe(1);
    expect(computeStats("word ".repeat(2300), "en").readingMinutes).toBe(10);
    // Beyond a certain length the words are counted by a faster rule. It must not come to another result.
    expect(computeStats("isn't it so ".repeat(20_000), "en").words).toBe(60_000);
  });
});

describe("the words for it", () => {
  it("knows one from many, and hours from minutes", () => {
    expect(formatCount(1, "{count} word", "{count} words")).toBe("1 word");
    expect(formatCount(1513, "{count} character", "{count} characters")).toBe("1,513 characters");
    expect([1, 59, 60, 95].map(formatReadingTime)).toEqual(["1 min read", "59 min read", "1 h read", "1 h 35 min read"]);
  });
});
