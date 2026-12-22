import { describe, expect, it } from "vitest";
import { blockOf, choose, findBlocks, slashAt } from "./blocks";

/** Chooses a block with the caret at the end of the text, and shows the selection that follows. */
function written(before: string, id: string, after = ""): string {
  const value = before + after;
  const slash = slashAt(value, before.length);
  const { make, alone } = blockOf(id);
  if (!slash || !make) throw new Error("There is no slash command here");
  const edit = choose({ value, start: before.length, end: before.length }, slash, make, alone);
  const text = value.slice(0, edit.from) + edit.insert + value.slice(edit.to);
  return `${text.slice(0, edit.selStart)}⟨${text.slice(edit.selStart, edit.selEnd)}⟩${text.slice(edit.selEnd)}`;
}

describe("slashAt", () => {
  it("opens where a line starts, also behind the marks of a list or a quote", () => {
    for (const text of ["/", "Text\n/tab", "- /quote", "> 1. /", "- [ ] /task list"]) expect(slashAt(text, text.length), text).not.toBeNull();
    expect(slashAt("- /heading 1", 12)).toEqual({ from: 2, to: 12, query: "heading 1" });
  });

  it("stays closed for paths, dates, fractions and programs", () => {
    for (const text of ["and/or", "/usr/bin", "1/2", "// a comment", "/ ", "a /"]) expect(slashAt(text, text.length), text).toBeNull();
    const program = "```js\n/re\n```";
    expect(slashAt(program, 9)).toBeNull();
  });
});

describe("findBlocks", () => {
  it("offers everything first, then what fits the word", () => {
    expect(findBlocks("")[0].id).toBe("h1");
    expect(findBlocks("tab")[0].id).toBe("table");
    expect(findBlocks("latex")[0].id).toBe("formula");
    expect(findBlocks("todo")[0].id).toBe("task");
    expect(findBlocks("zebra")).toEqual([]);
  });
});

describe("choose", () => {
  it("replaces the command by the block", () => {
    expect(written("/h", "h2")).toBe("## ⟨⟩");
    expect(written("Before\n\n/quo", "quote", "\n\nAfter")).toBe("Before\n\n> ⟨⟩\n\nAfter");
    expect(written("/", "formula")).toBe("$$\n⟨⟩\n$$\n");
    expect(written("One\n\n/slide", "slide")).toBe("One\n\n---\n\n## ⟨⟩\n");
  });

  it("keeps what was already on the line", () => {
    expect(written("/h", "h1", "Welcome")).toBe("# ⟨⟩Welcome");
  });

  it("turns one kind of list into another, and leaves the list for a block of its own", () => {
    expect(written("- a\n- /num", "ordered")).toBe("- a\n1. ⟨⟩");
    expect(written("- a\n- /", "rule")).toBe("- a\n\n---⟨⟩\n");
  });

  it("selects the first cell of a new table", () => {
    expect(written("/tab", "table").split("\n")[0]).toBe("| ⟨Column 1⟩ | Column 2 | Column 3 |");
  });
});
