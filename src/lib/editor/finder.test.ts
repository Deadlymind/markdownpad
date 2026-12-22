import { describe, expect, it } from "vitest";
import { PlainText } from "@/test/text";
import { Finder } from "./finder";

const look = (text: string) => {
  const box = new PlainText(text);
  return { box, finder: new Finder(box) };
};

describe("Finder", () => {
  it("starts with what is selected, at the place where the caret is", () => {
    const { box, finder } = look("cat Cat catalogue ⟨cat⟩");
    finder.open();
    expect(finder.state.get()).toMatchObject({ open: true, query: "cat", active: 3 });
    expect(box.shown.matches).toHaveLength(4);
    finder.step();
    expect(finder.state.get().active).toBe(0);
    finder.step(true);
    expect(finder.state.get().active).toBe(3);
  });

  it("does not look for a whole passage", () => {
    const { finder } = look("⟨one\ntwo⟩");
    finder.open();
    expect(finder.state.get().query).toBe("");
  });

  it("replaces one after the other, even when the new word contains the old one", () => {
    const { box, finder } = look("⟨⟩cat, cat, cat");
    finder.open(true);
    finder.ask("cat");
    finder.setReplacement("cats");
    finder.replace();
    finder.replace();
    expect(box.state().value).toBe("cats, cats, cat");
    expect(finder.state.get().active).toBe(2);
  });

  it("replaces all as one step and says how many there were", () => {
    const { box, finder } = look("⟨⟩cat Cat concat");
    finder.ask("cat");
    finder.setOption("wholeWord", true);
    finder.setReplacement("dog");
    expect(finder.replaceAll()).toBe(2);
    expect(box.state().value).toBe("dog dog concat");
    expect(finder.replaceAll()).toBe(0);
  });

  it("selects the match it stands at when it closes, and marks nothing any more", () => {
    const { box, finder } = look("⟨⟩one two");
    finder.open();
    finder.ask("two");
    expect(box.shown.active).toBe(0);
    finder.close();
    expect(box.drawn()).toBe("one ⟨two⟩");
    expect(box.shown.matches).toHaveLength(0);
  });

  it("looks again when the text changes under it", () => {
    const { box, finder } = look("a⟨⟩");
    finder.open();
    finder.ask("a");
    box.type(" a");
    finder.refresh();
    expect(finder.state.get().result.matches).toHaveLength(2);
  });
});
