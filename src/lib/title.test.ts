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
    // Signs that are words here stay, and those that are not go.
    ["# C# in depth", "C# in depth"],
    ["## snake_case, a > b and 2 * 3 ##", "snake_case, a > b and 2 * 3"],
    ["# Signs \\*as they are\\*", "Signs *as they are*"],
    ["# Press <kbd>Ctrl</kbd> in `run_me`", "Press Ctrl in run_me"],
    ["# Before<br>after", "Before after"],
    ["```sh\n# a comment in code\nls\n```\n\n# The heading", "The heading"],
    ["```js\nconst a = 1;\n```", "const a = 1;"],
    ["<!-- not this -->\n\n> Said by someone", "Said by someone"],
    ["- [x] Buy milk\n- [ ] Bread", "Buy milk"],
  ])("reads %j as %s", (content, title) => {
    expect(deriveTitle(content)).toBe(title);
  });

  it("is never longer than a line in the list", () => {
    expect(deriveTitle(`# ${"word ".repeat(60)}`).length).toBeLessThanOrEqual(80);
    // The eightieth letter is the first half of a trumpet, so it goes.
    expect(deriveTitle(`# ${"x".repeat(79)}🎺`)).toBe("x".repeat(79));
  });
});
