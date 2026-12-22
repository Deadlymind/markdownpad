import { describe, expect, it } from "vitest";
import { after, stateOf } from "@/test/marked";
import { enter, linkOver, shortcut, tab } from "./typing";

const key = (name: string, more: Partial<Parameters<typeof shortcut>[0]> = {}) => ({ key: name, code: "", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...more });

/** What a combination of keys makes of a text. */
function pressed(text: string, stroke: Parameters<typeof shortcut>[0]): string | null {
  const state = stateOf(text);
  const edit = shortcut(stroke)?.(state);
  return edit ? after(state, edit) : null;
}

describe("shortcut", () => {
  it("knows the common ones, with Ctrl and with Command", () => {
    expect(pressed("a ⟨b⟩", key("b", { ctrlKey: true }))).toBe("a **⟨b⟩**");
    expect(pressed("a ⟨b⟩", key("I", { metaKey: true }))).toBe("a *⟨b⟩*");
  });

  it("goes by the place of the key where Shift changes the sign on it", () => {
    // On a French keyboard Shift and this key type a 8, on a German one an opening bracket.
    expect(pressed("⟨⟩one", key("(", { ctrlKey: true, shiftKey: true, code: "Digit8" }))).toBe("- ⟨⟩one");
    expect(pressed("⟨⟩one", key(":", { ctrlKey: true, shiftKey: true, code: "Period" }))).toBe("> ⟨⟩one");
  });

  it("leaves everything else to the browser", () => {
    expect(shortcut(key("b"))).toBeNull();
    expect(shortcut(key("a", { ctrlKey: true }))).toBeNull();
    expect(shortcut(key("ArrowUp", { altKey: true, shiftKey: true }))).toBeNull();
  });

  it("moves lines, but no row above the heading of its table", () => {
    expect(pressed("a\n⟨⟩b", key("ArrowUp", { altKey: true }))).toBe("⟨⟩b\na");
    expect(pressed("| h |\n| --- |\n| ⟨⟩a |", key("ArrowUp", { altKey: true }))).toBeNull();
  });
});

describe("enter and tab", () => {
  const run = (text: string, command: typeof enter) => {
    const state = stateOf(text);
    const edit = command(state);
    return edit ? after(state, edit) : null;
  };

  it("walk through a table", () => {
    expect(run("| a | b |\n| --- | --- |\n| ⟨⟩c | d |", tab(false))).toBe("| a   | b   |\n| --- | --- |\n| c   | ⟨d⟩   |");
    expect(run("| ⟨⟩a |\n| --- |\n| c |", enter)).toBe("| a   |\n| --- |\n| ⟨c⟩   |");
  });

  it("make room above a table from the start of its first line", () => {
    expect(run("⟨⟩| a |\n| --- |\n| c |", enter)).toBeNull();
  });

  it("continue a list and indent it", () => {
    expect(run("- a⟨⟩", enter)).toBe("- a\n- ⟨⟩");
    expect(run("- a\n- ⟨⟩b", tab(false))).toBe("- a\n  - ⟨⟩b");
  });
});

describe("linkOver", () => {
  const paste = (text: string, pasted: string) => {
    const state = stateOf(text);
    const edit = linkOver(state, pasted);
    return edit ? after(state, edit) : null;
  };

  it("links the selected words to a pasted address", () => {
    expect(paste("see ⟨this page⟩.", " https://example.com/a \n")).toBe("see [this page](https://example.com/a)⟨⟩.");
    expect(paste("⟨x⟩", "https://example.com/a_(b)")).toBe("[x](<https://example.com/a_(b)>)⟨⟩");
  });

  it("pastes as usual without a selection, over an address, and for other text", () => {
    expect(paste("⟨⟩", "https://example.com")).toBeNull();
    expect(paste("⟨https://old.example⟩", "https://example.com")).toBeNull();
    expect(paste("⟨word⟩", "two words")).toBeNull();
  });
});
