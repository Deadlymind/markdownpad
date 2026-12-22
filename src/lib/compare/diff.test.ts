import { describe, expect, it } from "vitest";
import { common, compare, fold, type Part, tally, words } from "./diff";

const show = (parts: readonly Part[]) => parts.map(({ kind, text }) => ({ same: text, out: `[-${text}-]`, in: `{+${text}+}` })[kind]).join("");
const before = (parts: readonly Part[]) => parts.filter(({ kind }) => kind !== "in").map(({ text }) => text).join("");
const after = (parts: readonly Part[]) => parts.filter(({ kind }) => kind !== "out").map(({ text }) => text).join("");

/** The same numbers on every run. */
function dice(seed: number) {
  let state = seed;
  return (sides: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % sides;
  };
}

/** The slow way to find out how much two rows have in common. */
function longest(a: readonly string[], b: readonly string[]): number {
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  return table[0][0];
}

describe("compare", () => {
  it("strikes out words, not letters", () => {
    const parts = compare("It was a dark and stormy night, and basically everyone in the house was really quite tired.", "It was a dark and stormy night, and everyone in the house was tired.");
    expect(show(parts)).toBe("It was a dark and stormy night, and [-basically -]everyone in the house was[- really quite-] tired.");
    expect(tally(parts)).toEqual({ gone: 3, come: 0 });
  });

  it("finds as much in common as there is", () => {
    const roll = dice(7);
    for (let round = 0; round < 600; round++) {
      const row = () => Array.from({ length: roll(14) }, () => "abcde"[roll(5)]);
      const [a, b] = [row(), row()];
      const pairs = common(a, b);
      expect(pairs.length).toBe(longest(a, b));
      pairs.forEach(([x, y], index) => {
        expect(a[x]).toBe(b[y]);
        if (index > 0) expect(x > pairs[index - 1][0] && y > pairs[index - 1][1]).toBe(true);
      });
    }
  });

  it("gives both texts back, whatever they are", () => {
    const roll = dice(11);
    for (let round = 0; round < 400; round++) {
      const text = () => Array.from({ length: roll(24) }, () => ["one", "two ", "\n", " ", "**", "三", "é", ". "][roll(8)]).join("");
      const [a, b] = [text(), text()];
      const parts = compare(a, b);
      expect(before(parts)).toBe(a);
      expect(after(parts)).toBe(b);
    }
  });

  it("keeps words with an apostrophe or a hyphen whole", () => {
    expect(words("it's a well-known fact").filter((word) => word.trim())).toEqual(["it's", "a", "well-known", "fact"]);
  });

  it("folds long passages that stayed the same", () => {
    const lines = Array.from({ length: 30 }, (_, index) => `line ${index}\n`);
    const changed = lines.with(14, "new\n");
    const folded = fold(compare(lines.join(""), changed.join("")));
    expect(folded.map(({ kind }) => kind)).toEqual(["fold", "parts", "fold"]);
  });
});
