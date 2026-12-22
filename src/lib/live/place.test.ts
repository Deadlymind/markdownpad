import { describe, expect, it } from "vitest";
import { caretAt, type Face, offsetNear, place, type Seen, type Word } from "./place";
import { chunksOf, spread, twinsOf, wordsOf } from "./twins";

describe("twins", () => {
  it("finds the source of every word on the page", () => {
    const source = "# Plain text becomes a finished page\n\nThe signs are **Markdown**, see [the spec](https://x.y) and *two words*.\n\n| Sign | Shows |\n| --- | --- |\n| two stars | **bold type** |\n\n- [ ] Your turn\n";
    const page = "Plain text becomes a finished page The signs are Markdown, see the spec and two words. Sign Shows two stars bold type Your turn";
    const words = wordsOf(page).map(({ from, to }) => page.slice(from, to));
    const chunks = chunksOf(source);
    expect(twinsOf(words, chunks).map((chunk) => chunks[chunk]?.word)).toEqual(words);
  });

  it("cuts Japanese between any two characters", () => {
    expect(chunksOf("これは**太字**です。").map(({ word }) => word)).toEqual([..."これは太字です。"]);
  });
});

describe("spread", () => {
  it("keeps the order, the gap and the edges", () => {
    expect(spread([{ at: 0, width: 10 }, { at: 0, width: 10 }], 2)).toEqual([-6, 6]);
    expect(spread([{ at: 0, width: 10 }, { at: 0, width: 10 }], 2, 0)).toEqual([0, 12]);
    expect(spread([{ at: 90, width: 10 }, { at: 95, width: 10 }], 2, 0, 100)).toEqual([78, 90]);
    expect(spread([], 2)).toEqual([]);
  });
});

// A page on which every letter is half as wide as it is high.
const face: Face = { width: (text, size, code) => [...text].length * size * (code ? 0.6 : 0.575) };

function setPage(source: string): Seen {
  const words: Word[] = [];
  let base = 60;
  const flow = (text: string, size: number, left: number, right: number) => {
    let x = left;
    for (const { from, to } of wordsOf(text)) {
      const width = (to - from) * size * 0.5;
      if (x + width > right) {
        x = left;
        base += size * 1.6;
      }
      words.push({ text: text.slice(from, to), left: x, right: x + width, base, size, code: false, rtl: false });
      x += width + size * 0.25;
    }
    base += size * 2.6;
  };
  const cells: Seen["cells"] = new Map();
  source.split("\n").forEach((line) => {
    if (line.startsWith("# ")) flow(line.slice(2), 40, 100, 1000);
    else if (line) flow(line.replace(/^- \[x\] |\*\*/g, ""), 20, line.startsWith("-") ? 134 : 100, 700);
  });
  return { words, cells, rules: new Map(), code: new Map(), drawn: new Map(), column: { left: 100, right: 700 }, size: 20, width: 1100, rtl: false };
}

describe("place", () => {
  const source = "# Plain text becomes a page\n\nThe signs on the left are **Markdown**. Drag the line across them and they turn into type, headings and lists.\n\n- [x] Free, with no account";
  const seen = setPage(source);
  const { items, twins } = place(source, seen, face);

  it("puts every word near its twin and on the same line", () => {
    expect(twins.every((chunk) => chunk >= 0)).toBe(true);
    seen.words.forEach((word) => {
      const near = items.filter((item) => item.base === word.base && source.slice(item.from, item.to).replaceAll("*", "").includes(word.text));
      expect(near.length).toBeGreaterThan(0);
      expect(Math.min(...near.map((item) => Math.abs(item.left - word.left)))).toBeLessThan(60);
    });
  });

  it("never sets two words on top of each other", () => {
    const lines = new Map<number, typeof items>();
    for (const item of items) if (item.to > item.from) lines.set(item.base, [...(lines.get(item.base) ?? []), item]);
    for (const line of lines.values()) {
      const inOrder = [...line].sort((a, b) => a.left - b.left);
      inOrder.slice(1).forEach((item, index) => expect(item.left).toBeGreaterThanOrEqual(inOrder[index].left + inOrder[index].width - 0.01));
    }
  });

  it("finds its way from a character to a place and back", () => {
    for (let offset = 0; offset <= source.length; offset++) {
      const caret = caretAt(items, source, offset, face);
      expect(caret).not.toBeNull();
      if (!caret) continue;
      expect(Math.abs(offsetNear([caret.item], source, caret.left, caret.item.base, face) - offset)).toBeLessThanOrEqual(1);
    }
  });
});
