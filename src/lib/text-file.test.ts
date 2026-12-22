import { describe, expect, it } from "vitest";
import { textOf } from "./text-file";

const bytes = (...values: number[]) => new Uint8Array(values);
const utf8 = (text: string) => new TextEncoder().encode(text);

describe("the text of a file", () => {
  it("reads UTF-8, with and without a mark at the start", () => {
    expect(textOf(utf8("# Grüße, 你好 🎺"))).toBe("# Grüße, 你好 🎺");
    expect(textOf(bytes(0xef, 0xbb, 0xbf, ...utf8("# Marked")))).toBe("# Marked");
    expect(textOf(bytes())).toBe("");
  });

  it("reads what the notepad of Windows calls Unicode", () => {
    expect(textOf(bytes(0xff, 0xfe, 0x23, 0x00, 0x20, 0x00, 0xe9, 0x00))).toBe("# é");
    expect(textOf(bytes(0xfe, 0xff, 0x00, 0x23, 0x00, 0x20, 0x00, 0xe9))).toBe("# é");
  });

  it("reads files from before UTF-8 as Windows wrote them", () => {
    expect(textOf(bytes(0x23, 0x20, 0x47, 0x72, 0xfc, 0xdf, 0x65))).toBe("# Grüße");
  });

  it("ends every line the same way", () => {
    expect(textOf(utf8("one\r\ntwo\rthree\n"))).toBe("one\ntwo\nthree\n");
  });

  it("knows what is no text", () => {
    expect(textOf(bytes(0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00))).toBeNull();
    expect(textOf(bytes(0x25, 0x50, 0x44, 0x46, 0x2d, 0xe2, 0x00, 0x9c))).toBeNull();
  });
});
