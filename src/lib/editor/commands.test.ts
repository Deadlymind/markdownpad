import { describe, expect, it } from "vitest";
import { run } from "@/test/marked";
import { continueOnEnter, indentOnTab, insertFootnote, moveLines, setHeading, smallestEdit, toggleList, toggleTaskAtLine, toggleWrap } from "./commands";

const wrap = (marker: string) => (state: Parameters<typeof toggleWrap>[0]) => toggleWrap(state, marker);
const tab = (state: Parameters<typeof indentOnTab>[0]) => indentOnTab(state, false);
const back = (state: Parameters<typeof indentOnTab>[0]) => indentOnTab(state, true);

describe("inline signs", () => {
  it("go around the selection and off again", () => {
    expect(run("a ⟨word⟩ b", wrap("**"))).toBe("a **⟨word⟩** b");
    expect(run("a **⟨word⟩** b", wrap("**"))).toBe("a ⟨word⟩ b");
  });

  it("give every paragraph its own pair", () => {
    expect(run("⟨one\n\n- two\n> three⟩", wrap("**"))).toBe("⟨**one**\n\n- **two**\n> **three**⟩");
    expect(run("⟨**one**\n\n- **two**⟩", wrap("**"))).toBe("⟨one\n\n- two⟩");
  });

  it("turn several lines of code into a block", () => {
    expect(run("⟨one\ntwo⟩", wrap("`"))).toBe("```⟨⟩\none\ntwo\n```\n");
  });
});

describe("Enter in a list", () => {
  it("starts the next item and counts the others on", () => {
    expect(run("1. a⟨⟩\n2. b\n   - x\n3. c\n\ntext", continueOnEnter)).toBe("1. a\n2. ⟨⟩\n3. b\n   - x\n4. c\n\ntext");
    expect(run("9. a⟨⟩bc\n10. b\n11. c", continueOnEnter)).toBe("9. a\n10. ⟨⟩bc\n11. b\n12. c");
  });

  it("leaves a list of ones alone", () => {
    expect(run("1. a⟨⟩\n1. b", continueOnEnter)).toBe("1. a\n1. ⟨⟩\n1. b");
  });

  it("starts an open task after a finished one", () => {
    expect(run("- [x] a⟨⟩", continueOnEnter)).toBe("- [x] a\n- [ ] ⟨⟩");
  });

  it("moves out one level on an empty item, then ends the list", () => {
    expect(run("1. a\n   1. b\n   2. ⟨⟩\n2. c", continueOnEnter)).toBe("1. a\n   1. b\n2. ⟨⟩\n3. c");
    expect(run("- a\n- ⟨⟩", continueOnEnter)).toBe("- a\n⟨⟩");
  });

  it("does nothing special in plain text", () => {
    expect(run("plain⟨⟩ text", continueOnEnter)).toBeNull();
  });
});

describe("Tab", () => {
  it("nests an item under the one above and counts both lists again", () => {
    expect(run("1. a\n2. b⟨⟩\n3. c\n4. d", tab)).toBe("1. a\n   1. b⟨⟩\n2. c\n3. d");
    expect(run("1. a\n   1. b⟨⟩\n2. c", back)).toBe("1. a\n2. b⟨⟩\n3. c");
  });

  it("indents text by two spaces", () => {
    expect(run("text⟨⟩", tab)).toBe("text  ⟨⟩");
  });
});

describe("whole lines", () => {
  it("move past their neighbours", () => {
    expect(run("one\nt⟨w⟩o\nthree", (state) => moveLines(state, true))).toBe("t⟨w⟩o\none\nthree");
    expect(run("one\nt⟨w⟩o\nthree", (state) => moveLines(state, false))).toBe("one\nthree\nt⟨w⟩o");
    expect(run("one\nth⟨⟩ree", (state) => moveLines(state, false))).toBeNull();
  });

  it("stay together with an empty one at their end", () => {
    expect(run("⟨one\n\n⟩two\nthree", (state) => moveLines(state, false))).toBe("two\n⟨one\n\n⟩three");
    expect(run("two\n⟨one\n\n⟩three", (state) => moveLines(state, true))).toBe("⟨one\n\n⟩two\nthree");
    expect(run("⟨one\n⟩two", (state) => moveLines(state, false))).toBe("two\n⟨one⟩");
  });

  it("become headings and lists, and plain again", () => {
    expect(run("wo⟨⟩rd", (state) => setHeading(state, 2))).toBe("## wo⟨⟩rd");
    expect(run("## wo⟨⟩rd", (state) => setHeading(state, 2))).toBe("wo⟨⟩rd");
    expect(run("⟨one\ntwo⟩", (state) => toggleList(state, "ordered"))).toBe("⟨1. one\n2. two⟩");
  });

  it("start at the very beginning, even when the first one is empty", () => {
    expect(run("⟨⟩\none", (state) => setHeading(state, 1))).toBe("# ⟨⟩\none");
    expect(run("⟨⟩\none", (state) => toggleList(state, "bullet"))).toBe("- ⟨⟩\none");
    expect(run("\no⟨⟩ne", (state) => moveLines(state, true))).toBe("o⟨⟩ne\n");
    expect(run("⟨⟩\none", (state) => moveLines(state, true))).toBeNull();
  });
});

describe("single changes", () => {
  it("add a footnote with the next free number", () => {
    expect(run("Some⟨⟩ text.\n\nMore[^1].\n\n[^1]: note\n", insertFootnote)).toBe("Some[^2] text.\n\nMore[^1].\n\n[^1]: note\n[^2]: ⟨⟩");
  });

  it("tick a task without touching anything else", () => {
    expect(toggleTaskAtLine("a\n- [ ] b", 1)).toMatchObject({ from: 5, to: 6, insert: "x" });
    expect(toggleTaskAtLine("a\n- [x] b", 1)).toMatchObject({ from: 5, to: 6, insert: " " });
    expect(toggleTaskAtLine("a\nb", 1)).toBeNull();
  });

  it("are as small as they can be, and never cut an emoji in half", () => {
    expect(smallestEdit("aaa", "aaaa")).toMatchObject({ from: 3, to: 3, insert: "a" });
    expect(smallestEdit("abc😀def", "abc😁def")).toMatchObject({ from: 3, to: 5, insert: "😁" });
  });
});
