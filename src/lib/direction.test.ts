import { describe, expect, it } from "vitest";
import { directionOf } from "./direction";

describe("directionOf", () => {
  it("follows most of the letters", () => {
    expect(directionOf("مرحبا بكم جميعا في صفحة MarkdownPad")).toBe("rtl");
    expect(directionOf("Hello, مرحبا and more")).toBe("ltr");
    expect(directionOf("123")).toBe("ltr");
    expect(directionOf("123", "rtl")).toBe("rtl");
  });
});
