import { describe, expect, it } from "vitest";
import { deriveTitle } from "./title";

describe("deriveTitle", () => {
  it.each([
    ["# The **first** heading\n\ntext", "The first heading"],
    ["Some text\n\n## A heading later", "A heading later"],
    ["Only a line of text", "Only a line of text"],
    ["---\ntitle: \"From the top\"\n---\n\n# Another", "From the top"],
    ["---\n\n# After a rule", "After a rule"],
    ["![](attachment:x)\n\n[A link](https://x.y) first", "A link first"],
    ["", "Untitled"],
    ["\n\n***\n", "Untitled"],
  ])("reads %j as %s", (content, title) => {
    expect(deriveTitle(content)).toBe(title);
  });

  it("is never longer than a line in the list", () => {
    expect(deriveTitle(`# ${"word ".repeat(60)}`).length).toBeLessThanOrEqual(80);
  });
});
