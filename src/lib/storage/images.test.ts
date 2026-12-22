import { describe, expect, it } from "vitest";
import { openLibrary, type StoredImage } from "./db";
import { ImageStore } from "./images";

const HOUR = 60 * 60 * 1000;
const picture = (id: string, hours: number): StoredImage => ({ id, name: id, type: "image/png", blob: new Blob([id]), createdAt: Date.now() - hours * HOUR });

/** What is left of four pictures. Without a browser, everything is kept in memory. */
async function left(contents: string[], earlier: () => Promise<string[]>): Promise<string[]> {
  const library = openLibrary();
  await library.put("images", picture("shown", 72), picture("shown-before", 72), picture("loose", 72), picture("just-cut", 12));
  await new ImageStore(library).collectGarbage(contents, earlier).catch(() => undefined);
  return (await library.all<StoredImage>("images")).map(({ id }) => id);
}

describe("pictures that nothing refers to", () => {
  it("go after a day", async () => {
    expect(await left(["![](attachment:shown)"], () => Promise.resolve(["None", "![](attachment:shown-before)"]))).toEqual(["shown", "shown-before", "just-cut"]);
  });

  it("stay when the earlier versions cannot be asked", async () => {
    expect(await left(["![](attachment:shown)"], () => Promise.reject(new Error("blocked")))).toHaveLength(4);
  });

  it("are the only reason to read the earlier versions", async () => {
    let asked = 0;
    const earlier = () => {
      asked++;
      return Promise.resolve([]);
    };
    expect(await left(["![](attachment:shown) ![](attachment:shown-before)", '<img src="attachment:loose">'], earlier)).toHaveLength(4);
    expect(asked).toBe(0);
  });
});
