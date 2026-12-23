import { describe, expect, it } from "vitest";
import { PlainText } from "@/test/text";
import { Suggestions } from "./suggestions";

const type = (text: string, typed: string) => {
  const box = new PlainText(text);
  const list = new Suggestions(box);
  for (const letter of typed) {
    box.type(letter);
    list.look();
  }
  return { box, list };
};
const ids = (list: Suggestions) => list.offer.get()?.blocks.map(({ id }) => id) ?? [];

describe("Suggestions", () => {
  it("opens on a slash at the start of a line and narrows while someone types", () => {
    const { list } = type("text\n⟨⟩", "/");
    const all = ids(list).length;
    expect(all).toBeGreaterThan(10);
    expect(ids(type("text\n⟨⟩", "/tab").list)[0]).toBe("table");
    expect(ids(type("text⟨⟩", "/").list)).toEqual([]);
  });

  it("puts in the chosen block and takes the slash away", () => {
    const { box, list } = type("text\n⟨⟩", "/quote");
    expect(list.key("Enter")).toBe(true);
    expect(box.drawn()).toBe("text\n> ⟨⟩");
    expect(list.offer.get()).toBeNull();
    expect(list.key("Enter")).toBe(false);
  });

  it("goes round at both ends", () => {
    const { list } = type("⟨⟩", "/");
    list.key("ArrowUp");
    expect(list.offer.get()?.at).toBe(ids(list).length - 1);
    list.key("ArrowDown");
    expect(list.offer.get()?.at).toBe(0);
  });

  it("stays away after Escape, until there is another slash", () => {
    const { box, list } = type("⟨⟩", "/");
    list.key("Escape");
    box.type("t");
    list.look();
    expect(list.offer.get()).toBeNull();
    box.type("\n");
    list.look();
    box.type("/");
    list.look();
    expect(list.offer.get()?.slash.from).toBe(3);
  });

  it("leaves blocks that need more than the text to someone else", () => {
    const { box, list } = type("⟨⟩", "/image");
    const asked: string[] = [];
    list.onOther(({ id }) => {
      asked.push(id);
      return null;
    });
    list.key("Tab");
    expect(asked).toEqual(["image"]);
    expect(box.drawn()).toBe("⟨⟩");
  });

  it("takes the slash away also when a block finds nothing to put in", () => {
    const { box, list } = type("text\n⟨⟩", "/toc");
    list.onOther(() => () => null);
    list.key("Enter");
    expect(box.drawn()).toBe("text\n⟨⟩");
  });
});
