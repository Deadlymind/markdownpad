import { describe, expect, it } from "vitest";
import type { Doc } from "@/lib/storage/doc-store";
import { searchDocs } from "./search";

const doc = (title: string, content: string): Doc => ({ id: title, title, autoTitle: false, content, createdAt: 0, updatedAt: 0 });

describe("searchDocs", () => {
  it("finds a word whatever its case, and shows it as it was written", () => {
    // The dotted capital I becomes two characters in lower case, which used to shift the marked place.
    const [hit] = searchDocs([doc("Travel", "İstanbul, İzmir and then ANKARA by train")], "ankara");
    expect(hit).toMatchObject({ count: 1, match: "ANKARA", after: " by train" });
  });

  it("puts documents with the word in their title first", () => {
    const found = searchDocs([doc("Shopping", "a semicolon"), doc("The semicolon", "text"), doc("Other", "nothing")], "semicolon");
    expect(found.map(({ doc: { title }, count }) => [title, count])).toEqual([
      ["The semicolon", 0],
      ["Shopping", 1],
    ]);
  });

  it("takes signs literally and an empty query as no query", () => {
    expect(searchDocs([doc("a", "costs $5 (net)")], "$5 (")).toHaveLength(1);
    expect(searchDocs([doc("a", "text")], "  ")).toEqual([]);
  });
});
