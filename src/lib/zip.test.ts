import { describe, expect, it } from "vitest";
import { checksum, contentsOf, type Loose, zip } from "./zip";

const bytes = (text: string) => new TextEncoder().encode(text);
const packed = async (files: Loose[]) => new Uint8Array(await zip(files).arrayBuffer());
const read = async (file: Uint8Array<ArrayBuffer>) => Promise.all(contentsOf(file).map(async (one) => [one.name, new TextDecoder().decode(await one.read())]));
const from64 = (text: string) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

describe("a ZIP file", () => {
  it("gives back what was put in, with names, folders and dates", async () => {
    const at = new Date(2026, 2, 29, 17, 45, 58).getTime();
    const file = await packed([
      { name: "Küche/Pfannkuchen für zwei.md", bytes: bytes("# Pfannkuchen\n"), at },
      { name: "空.md", bytes: bytes(""), at },
      { name: "Letter.md", bytes: bytes("Dear neighbour,\n".repeat(5000)), at },
    ]);
    expect(await read(file)).toEqual([
      ["Küche/Pfannkuchen für zwei.md", "# Pfannkuchen\n"],
      ["空.md", ""],
      ["Letter.md", "Dear neighbour,\n".repeat(5000)],
    ]);
    expect(contentsOf(file).map((one) => one.at)).toEqual([at, at, at]);
    expect(contentsOf(file)[2].size).toBe(80_000);
    expect(await read(await packed([]))).toEqual([]);
  });

  it("carries the sum that others check", () => {
    expect(checksum(bytes("123456789"))).toBe(0xcbf43926);
    expect(checksum(bytes(""))).toBe(0);
  });

  it("is found in front of a comment", async () => {
    const file = await packed([{ name: "a.md", bytes: bytes("A"), at: 0 }]);
    const long = new Uint8Array(file.length + 300);
    long.set(file);
    new DataView(long.buffer).setUint16(file.length - 2, 300, true);
    expect(await read(long)).toEqual([["a.md", "A"]]);
  });

  // Both hold Küche/Pfannkuchen.md and Notes.txt, squeezed. Windows PowerShell writes backslashes, and
  // the tar of Windows writes a folder, letters of DOS and the sizes behind the files.
  it.each([
    ["PowerShell", "UEsDBBQAAAgIAM16ll3NFOrFKgAAABgBAAAVAAAAS8O8Y2hlXFBmYW5ua3VjaGVuLm1kU1YISEvMy8suTc5IzePi8k3NyNFR8M3MSc5QKM1LUXDNTC3SUxh5olwAUEsDBBQAAAAIAM16ll10v8mXCgAAAAgAAAAJAAAATm90ZXMudHh0C8hJzMzT4+UCAFBLAQIUABQAAAgIAM16ll3NFOrFKgAAABgBAAAVAAAAAAAAAAAAAAAAAAAAAABLw7xjaGVcUGZhbm5rdWNoZW4ubWRQSwECFAAUAAAACADNepZddL/JlwoAAAAIAAAACQAAAAAAAAAAAAAAAABdAAAATm90ZXMudHh0UEsFBgAAAAACAAIAegAAAI4AAAAAAA=="],
    ["tar", "UEsDBBQAAAAAAM16ll0AAAAAAAAAAAAAAAAGACAAS4FjaGUvdXgLAAEEAAAAAAQAAAAAVVQNAAejhyprqIcqa6KHKmtQSwMEFAAIAAgAzXqWXQAAAAAAAAAAAAAAABQAIABLgWNoZS9QZmFubmt1Y2hlbi5tZHV4CwABBAAAAAAEAAAAAFVUDQAHo4cqa6iHKmujhyprU1YISEvMy8suTc5IzePi8k3NyNFR8M3MSc5QKM1LUXDNTC3SUxh5olwAUEsHCM0U6sUqAAAAGAEAAFBLAwQUAAgACADNepZdAAAAAAAAAAAAAAAACQAgAE5vdGVzLnR4dHV4CwABBAAAAAAEAAAAAFVUDQAHo4cqa6iHKmujhyprC8hJzMzT4+UCAFBLBwh0v8mXCgAAAAgAAABQSwECFAMUAAAAAADNepZdAAAAAAAAAAAAAAAABgAYAAAAAAAAAAAA/0EAAAAAS4FjaGUvdXgLAAEEAAAAAAQAAAAAVVQFAAGjhyprUEsBAhQDFAAIAAgAzXqWXc0U6sUqAAAAGAEAABQAGAAAAAAAAAAAALaBRAAAAEuBY2hlL1BmYW5ua3VjaGVuLm1kdXgLAAEEAAAAAAQAAAAAVVQFAAGjhyprUEsBAhQDFAAIAAgAzXqWXXS/yZcKAAAACAAAAAkAGAAAAAAAAAAAALaB0AAAAE5vdGVzLnR4dHV4CwABBAAAAAAEAAAAAFVUBQABo4cqa1BLBQYAAAAAAwADAPUAAAAxAQAAAAA="],
  ])("can come from %s", async (_name, file) => {
    expect(await read(from64(file))).toEqual([
      ["Küche/Pfannkuchen.md", `# Pfannkuchen\n\n${"Mehl, Milch und Eier. ".repeat(12)}\n`],
      ["Notes.txt", "Plain.\r\n"],
    ]);
  });

  it("is refused when it is none, is cut short or says something untrue", async () => {
    const file = await packed([{ name: "a.md", bytes: bytes("A long enough text"), at: 0 }]);
    expect(() => contentsOf(bytes("PK, but only in name"))).toThrow();
    expect(() => contentsOf(file.slice(0, -30))).toThrow();
    const lying = from64("UEsDBBQAAAAIAM16ll10v8mXCgAAAAgAAAAJAAAATm90ZXMudHh0C8hJzMzT4+UCAFBLAQIUABQAAAAIAM16ll10v8mXCgAAAAQAAAAJAAAAAAAAAAAAAAAAAAAAAABOb3Rlcy50eHRQSwUGAAAAAAEAAQA3AAAAMQAAAAAA");
    await expect(contentsOf(lying)[0].read()).rejects.toThrow();
  });
});
