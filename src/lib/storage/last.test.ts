import { describe, expect, it } from "vitest";
import type { StoredDoc } from "./db";
import { LastWords } from "./last";

const doc = (id: string, content: string, updatedAt = 20): StoredDoc => ({ id, title: "T", autoTitle: false, sample: false, content, createdAt: 1, updatedAt });

/** Like localStorage, with room for so many letters. */
function place(room = 10_000) {
  const items = new Map<string, string>();
  return {
    items,
    get length() {
      return items.size;
    },
    key: (index: number) => [...items.keys()][index] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    removeItem: (key: string) => void items.delete(key),
    setItem: (key: string, value: string) => {
      const others = [...items].reduce((sum, [name, text]) => sum + (name === key ? 0 : name.length + text.length), 0);
      if (others + key.length + value.length > room) throw new Error("Full");
      items.set(key, value);
    },
  };
}

describe("the last words of a page", () => {
  it("are found by the others, the oldest first, and not by the page itself", () => {
    const shelf = place();
    const one = new LastWords(() => shelf, "one");
    expect(one.write("a", doc("a", "Later", 30), doc("a", "Old", 10))).toBe(true);
    expect(one.write("b", doc("b", "Earlier", 20), undefined)).toBe(true);
    expect(one.write("c", null, doc("c", "Gone", 10))).toBe(true);
    expect(one.all()).toEqual([]);
    expect(new LastWords(() => shelf, "two").all()).toMatchObject([
      { id: "c", doc: null, base: 10 },
      { id: "b", doc: { content: "Earlier" }, base: null },
      { id: "a", doc: { content: "Later" }, base: 10 },
    ]);
  });

  it("go when they are safe elsewhere, unless the page has written on", () => {
    const shelf = place();
    const one = new LastWords(() => shelf, "one");
    const two = new LastWords(() => shelf, "two");
    one.write("a", doc("a", "First"), undefined);
    const [found] = two.all();
    one.write("a", doc("a", "Second"), undefined);
    two.release(found);
    expect(two.all()).toMatchObject([{ doc: { content: "Second" } }]);
    two.release(two.all()[0]);
    expect(shelf.items.size).toBe(0);
    one.write("a", doc("a", "Third"), undefined);
    one.drop("a");
    expect(shelf.items.size).toBe(0);
  });

  it("go with their document, whichever page they are from", () => {
    const shelf = place();
    new LastWords(() => shelf, "one").write("a", doc("a", "One"), undefined);
    new LastWords(() => shelf, "two").write("a", doc("a", "Two"), undefined);
    new LastWords(() => shelf, "two").write("ab", doc("ab", "Three"), undefined);
    new LastWords(() => shelf, "one").dropAll("a");
    expect(new LastWords(() => shelf, "three").all()).toMatchObject([{ id: "ab" }]);
  });

  it("are only what has changed, where the whole text does not fit", () => {
    const shelf = place(600);
    const long = "word ".repeat(200);
    const now = `${long.slice(0, 500)}and a new one ${long.slice(500)}`;
    const one = new LastWords(() => shelf, "one");
    expect(one.write("a", doc("a", now), doc("a", long, 10))).toBe(true);
    expect(new LastWords(() => shelf, "two").all()).toMatchObject([{ base: 10, doc: { content: "and a new one " }, cut: { from: 500, gone: 0, size: 1000 } }]);
    // A text that is stored nowhere yet cannot be cut.
    expect(one.write("b", doc("b", now), undefined)).toBe(false);
  });

  it("say when there is no place for them", () => {
    const refused = new LastWords(() => {
      throw new Error("Denied");
    }, "one");
    expect(refused.write("a", doc("a", "Words"), undefined)).toBe(false);
    expect(refused.all()).toEqual([]);
    refused.drop("a");
    refused.dropAll("a");
  });

  it("leave alone what is not theirs", () => {
    const shelf = place();
    shelf.setItem("markdownpad:settings", "{}");
    shelf.setItem("markdownpad:last.a.one", "{ damaged");
    expect(new LastWords(() => shelf, "two").all()).toEqual([]);
    expect(shelf.items.size).toBe(2);
  });
});
