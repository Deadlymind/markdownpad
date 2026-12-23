import { describe, expect, it } from "vitest";
import type { StoredDoc } from "./db";
import type { Left } from "./last";
import { distance, merge, settle, takesAway, together } from "./merge";

const doc = (content: string, updatedAt: number, more: Partial<StoredDoc> = {}): StoredDoc => ({ id: "d", title: "T", autoTitle: false, sample: false, content, createdAt: 1, updatedAt, ...more });

describe("together", () => {
  const base = "One.\n\nTwo.\n\nThree.\n";

  it("puts the changes of two pages into one text", () => {
    expect(together(base, "One and a half.\n\nTwo.\n\nThree.\n", "One.\n\nTwo.\n\nThree.\n\nFour.\n")).toBe("One and a half.\n\nTwo.\n\nThree.\n\nFour.\n");
    expect(together(base, "One.\n\nThree.\n", "Zero.\n\nOne.\n\nTwo.\n\nThree.\n")).toBe("Zero.\n\nOne.\n\nThree.\n");
    expect(together("- [ ] a\n- [ ] b\n", "- [x] a\n- [ ] b\n", "- [ ] a\n- [x] b\n")).toBe("- [x] a\n- [x] b\n");
  });

  it("keeps both when both have added something at the same place", () => {
    expect(together("Start.", "Start. Mine.", "Start. Theirs.")).toBe("Start. Theirs. Mine.");
    // Two words must not become one.
    expect(together("", "here", "there")).toBe("there here");
    expect(together("a\n\nb", "a\nmine\nb", "a\ntheirs\nb")).toBe("a\ntheirs mine\nb");
  });

  it("takes the only change there is", () => {
    expect(together(base, base, "Other")).toBe("Other");
    expect(together(base, "Other", base)).toBe("Other");
    expect(together(base, "Other", "Other")).toBe("Other");
  });

  it("does not guess where both have changed the same words", () => {
    expect(together("Written here", "Written now", "Written there")).toBeNull();
    expect(together("One text.", "Written here.", "Written there.")).toBeNull();
    // One has taken the word away that the other has gone on from.
    expect(together("one two", "one ", "one two three")).toBeNull();
  });
});

describe("merge", () => {
  it("joins the text of one page with the name and the folder of the other", () => {
    const base = doc("a", 10);
    const { doc: joined, lost } = merge(base, doc("a b", 20), doc("a", 30, { title: "New name", folder: "Trips" }), 25);
    expect(lost).toBe(false);
    expect(joined).toMatchObject({ content: "a b", title: "New name", folder: "Trips" });
    // Later than both, so that neither page takes it for its own.
    expect(joined.updatedAt).toBe(31);
  });

  it("takes a document out of its folder when either page has done so", () => {
    const base = doc("a", 10, { folder: "Trips" });
    expect(merge(base, doc("a b", 20, { folder: "Trips" }), doc("a", 15), 40).doc).not.toHaveProperty("folder");
    expect(merge(base, doc("a b", 20), doc("a c", 15, { folder: "Trips" }), 40).doc).not.toHaveProperty("folder");
  });

  it("gives the joined text the title of its first heading", () => {
    const auto = { autoTitle: true, title: "Old" };
    expect(merge(doc("# Old\n\nText\n", 10, auto), doc("# Old\n\nText and more\n", 20, auto), doc("# New\n\nText\n", 30, { ...auto, title: "New" }), 40).doc).toMatchObject({ content: "# New\n\nText and more\n", title: "New" });
  });

  it("says when a text has no place in it", () => {
    expect(merge(doc("One text.", 10), doc("Written here.", 20), doc("Written there.", 30), 40)).toMatchObject({ doc: { content: "Written here.", updatedAt: 40 }, lost: true });
    // Nobody knows what they have started from.
    expect(merge(undefined, doc("a", 20), doc("b", 30), 40).lost).toBe(true);
    expect(merge(undefined, doc("a", 20), doc("a", 30), 40).lost).toBe(false);
  });
});

describe("a tab with the classic design, which writes over whatever is stored", () => {
  it("shows by its text which state it has begun with", () => {
    const begun = doc("Dear reader,\n", 10);
    const here = doc("Dear reader,\nall of this was written here.\n", 20);
    const there = doc("Dear reader,\nhello.\n", 30);
    expect(distance(begun, there)).toBe(7);
    expect(distance(here, there)).toBeGreaterThan(7);
    expect(merge(begun, here, there, 40)).toMatchObject({ doc: { content: "Dear reader,\nhello.\nall of this was written here.\n" }, lost: false });
  });

  it("is only noticed when words go", () => {
    expect(takesAway(doc("one two", 1), doc("one two three", 2))).toBe(false);
    expect(takesAway(doc("one two", 1), doc("one two\n\n", 2))).toBe(false);
    expect(takesAway(doc("one  two", 1), doc("one two", 2))).toBe(false);
    expect(takesAway(doc("one two", 1), doc("one", 2))).toBe(true);
    expect(takesAway(doc("one two", 1), doc("one 2", 2))).toBe(true);
  });
});

describe("what a closed page has left behind", () => {
  const left = (words: StoredDoc | null, base: number | null, cut?: Left["cut"]): Left => ({ id: "d", doc: words, base, ...(cut ? { cut } : {}) });

  it("becomes the document", () => {
    expect(settle(left(doc("New", 20), null), undefined, undefined).doc?.content).toBe("New");
    expect(settle(left(doc("Old and new", 20), 10), doc("Old", 10), undefined)).toEqual({ doc: doc("Old and new", 20) });
  });

  it("is nothing new when the database has it after all", () => {
    expect(settle(left(doc("Old and new", 20), 10), doc("Old and new", 20), undefined)).toEqual({});
  });

  it("goes together with what someone has written here since", () => {
    const { doc: joined, aside } = settle(left(doc("One. Two. Three.", 20), 10), doc("One. Two.", 10), doc("Zero. One. Two.", 30));
    expect(joined?.content).toBe("Zero. One. Two. Three.");
    expect(aside).toBeUndefined();
  });

  it("stands aside, or takes the place, when the document has gone on without it", () => {
    expect(settle(left(doc("From there", 20), 10), doc("Later", 30), undefined)).toEqual({ aside: doc("From there", 20) });
    expect(settle(left(doc("From there", 40), 10), doc("Earlier", 30), undefined)).toEqual({ doc: doc("From there", 40), aside: doc("Earlier", 30) });
    // What is being written now stays where it is.
    expect(settle(left(doc("From there", 40), 10), doc("Earlier", 30), doc("Now", 35))).toEqual({ aside: doc("From there", 40) });
  });

  it("deletes only what nobody has touched since", () => {
    expect(settle(left(null, 10), doc("Old", 10), undefined)).toEqual({ doc: null });
    expect(settle(left(null, 10), doc("Newer", 30), undefined)).toEqual({});
    expect(settle(left(null, 10), doc("Old", 10), doc("Old and new", 40))).toEqual({});
    expect(settle(left(null, 10), undefined, undefined)).toEqual({});
  });

  it("can be the change alone, for a very long text", () => {
    const cut = { from: 4, gone: 3, size: 13 };
    expect(settle(left(doc("three", 20), 10, cut), doc("one two four.", 10), undefined).doc?.content).toBe("one three four.");
    // The database has got it in the meantime.
    expect(settle(left(doc("three", 20), 10, cut), doc("one three four.", 20), undefined)).toEqual({});
    // The text it belongs to is not there any more: the words are kept by themselves.
    expect(settle(left(doc("three", 20), 10, cut), doc("Something else", 30), undefined)).toEqual({ aside: doc("three", 20) });
    expect(settle(left(doc("three", 20), 10, cut), undefined, undefined)).toEqual({ doc: doc("three", 20) });
  });
});
