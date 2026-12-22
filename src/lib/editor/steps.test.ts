import { describe, expect, it } from "vitest";
import { stateOf } from "@/test/marked";
import type { Edit } from "./commands";
import { changeBetween, type Kind, kindOf, Steps } from "./steps";

/** A text box as someone uses it, with a clock. The selection is drawn in, as in "one ⟨two⟩ three". */
class Box {
  private now: { value: string; start: number; end: number };
  private readonly steps: Steps;
  private clock = 0;

  constructor(text: string) {
    this.now = stateOf(text);
    this.steps = new Steps(this.now.value);
  }

  wait(time: number): this {
    this.clock += time;
    return this;
  }

  put(from: number, to: number, text: string, kind: Kind): this {
    const { value, start, end } = this.now;
    const at = from + text.length;
    this.now = { value: value.slice(0, from) + text + value.slice(to), start: at, end: at };
    this.steps.record(this.now.value, kind, { start, end }, { start: at, end: at }, (this.clock += 100));
    return this;
  }

  type(text: string): this {
    for (const letter of text) this.put(this.now.start, this.now.end, letter, "typing");
    return this;
  }

  back(count = 1): this {
    for (let i = 0; i < count; i++) this.put(this.now.start === this.now.end ? this.now.start - 1 : this.now.start, this.now.end, "", "deleting");
    return this;
  }

  go(offset: number): this {
    this.now = { ...this.now, start: offset, end: offset };
    return this;
  }

  private take(edit: Edit | null): string | null {
    if (!edit) return null;
    const { value } = this.now;
    this.now = { value: value.slice(0, edit.from) + edit.insert + value.slice(edit.to), start: edit.selStart, end: edit.selEnd };
    return this.drawn();
  }

  undo = () => this.take(this.steps.undo());
  redo = () => this.take(this.steps.redo());

  drawn(): string {
    const { value, start, end } = this.now;
    return `${value.slice(0, start)}⟨${value.slice(start, end)}⟩${value.slice(end)}`;
  }
}

describe("steps", () => {
  it("take back what was typed in one go, and bring it again", () => {
    const box = new Box("Before ⟨⟩after").type("the comma ");
    expect(box.undo()).toBe("Before ⟨⟩after");
    expect(box.undo()).toBeNull();
    expect(box.redo()).toBe("Before the comma ⟨⟩after");
    expect(box.redo()).toBeNull();
  });

  it("are sentences and lines", () => {
    const box = new Box("⟨⟩").type("One pause. Two (or three.) Four\nfive");
    expect(box.undo()).toBe("One pause. Two (or three.) Four\n⟨⟩");
    expect(box.undo()).toBe("One pause. Two (or three.) ⟨⟩");
    expect(box.undo()).toBe("One pause. ⟨⟩");
    expect(box.undo()).toBe("⟨⟩");
  });

  it("do not stop inside a number or between two signs", () => {
    expect(new Box("⟨⟩").type("It costs 3.50, or so... it says").undo()).toBe("It costs 3.50, or so... ⟨⟩");
  });

  it("end with a pause, and where the caret goes elsewhere", () => {
    const paused = new Box("⟨⟩").type("one ").wait(3000).type("two");
    expect(paused.undo()).toBe("one ⟨⟩");
    const moved = new Box("ab⟨⟩").type("c").go(0).type("x");
    expect(moved.undo()).toBe("⟨⟩abc");
    expect(moved.undo()).toBe("ab⟨⟩");
  });

  it("keep a sentence that was deleted right after it was typed", () => {
    const box = new Box("⟨⟩").type("gone").back(4);
    expect(box.drawn()).toBe("⟨⟩");
    expect(box.undo()).toBe("gone⟨⟩");
    expect(box.undo()).toBe("⟨⟩");
  });

  it("join deletions in both directions", () => {
    const box = new Box("one two⟨⟩ three").back(3);
    box.put(4, 5, "", "deleting").put(4, 5, "", "deleting");
    expect(box.drawn()).toBe("one ⟨⟩hree");
    expect(box.undo()).toBe("one two⟨⟩ three");
  });

  it("give back a selection that was typed over", () => {
    const box = new Box("a ⟨bold⟩ word").type("new");
    expect(box.undo()).toBe("a ⟨bold⟩ word");
    expect(box.redo()).toBe("a new⟨⟩ word");
  });

  it("count a command as one, whatever was typed around it", () => {
    const box = new Box("⟨⟩").type("ab").put(0, 2, "**ab**", "other").type("c");
    expect(box.undo()).toBe("**ab**⟨⟩");
    expect(box.undo()).toBe("ab⟨⟩");
    expect(box.undo()).toBe("⟨⟩");
  });

  it("follow letters that are put together from several keys", () => {
    const box = new Box("x ⟨⟩").put(2, 2, "k", "typing").put(2, 3, "か", "typing").put(3, 3, "n", "typing").put(2, 4, "漢字", "typing");
    expect(box.drawn()).toBe("x 漢字⟨⟩");
    expect(box.undo()).toBe("x ⟨⟩");
  });

  it("leave nothing behind of a word that was given up", () => {
    const box = new Box("⟨⟩").type("one ").wait(3000).put(4, 4, "k", "typing").put(4, 5, "", "typing");
    expect(box.undo()).toBe("⟨⟩");
  });

  it("forget what was undone once something new is written", () => {
    const box = new Box("⟨⟩").type("one");
    box.undo();
    box.type("two");
    expect(box.redo()).toBeNull();
    expect(box.undo()).toBe("⟨⟩");
  });

  it("keep a thousand, and let the oldest go", () => {
    const box = new Box("⟨⟩");
    for (let i = 0; i < 1010; i++) box.wait(5000).type("a");
    let count = 0;
    while (box.undo()) count++;
    expect(count).toBe(1000);
    expect(box.drawn()).toBe(`${"a".repeat(10)}⟨⟩`);
  });
});

describe("a change from elsewhere", () => {
  const at = { start: 0, end: 0 };

  it("is a step only for someone who has steps to go back to", () => {
    const steps = new Steps("one");
    steps.take("two", at, 0);
    expect(steps.canUndo).toBe(false);
    steps.record("two!", "typing", at, at, 10);
    steps.take("three!", at, 20);
    expect(steps.undo()).toMatchObject({ from: 1, to: 5, insert: "wo" });
    expect(steps.undo()).toMatchObject({ from: 3, to: 4, insert: "" });
    expect(steps.undo()).toBeNull();
  });
});

describe("changeBetween", () => {
  it("finds the letter at the caret in a row of the same letters", () => {
    expect(changeBetween("aaa", "aaaa", 1)).toEqual({ from: 0, gone: "", came: "a" });
    expect(changeBetween("aaaa", "aaa", 2)).toEqual({ from: 2, gone: "a", came: "" });
    expect(changeBetween("abab", "ababab", 4)).toEqual({ from: 2, gone: "", came: "ab" });
  });

  it("does not follow a caret that stands elsewhere", () => {
    expect(changeBetween("abc", "abxc", 1)).toEqual({ from: 2, gone: "", came: "x" });
    expect(changeBetween("one two", "one 2", 0)).toEqual({ from: 4, gone: "two", came: "2" });
  });
});

describe("kindOf", () => {
  it("tells typing, deleting and everything else apart", () => {
    expect(["insertText", "insertLineBreak", "insertCompositionText", "deleteCompositionText"].map(kindOf)).toEqual(["typing", "typing", "typing", "typing"]);
    expect(["deleteContentBackward", "deleteWordForward", "deleteByCut"].map(kindOf)).toEqual(["deleting", "deleting", "other"]);
    expect(["insertFromPaste", "insertReplacementText", "insertFromDrop", ""].map(kindOf)).toEqual(["other", "other", "other", "other"]);
  });
});
