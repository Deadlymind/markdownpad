import { describe, expect, it } from "vitest";
import { openLibrary, type StoredImage } from "./db";
import { HELD, ImageStore } from "./images";

const HOUR = 60 * 60 * 1000;
const picture = (id: string, hours: number): StoredImage => ({ id, name: id, type: "image/png", blob: new Blob([id]), createdAt: Date.now() - hours * HOUR });

/** What is left of four pictures. Without a browser, everything is kept in memory. */
async function left(contents: string[], earlier: () => Promise<string[]>): Promise<string[]> {
  const library = openLibrary();
  await library.put("images", picture("shown", 72), picture("shown-before", 72), picture("loose", 72), picture("just-cut", 12));
  await new ImageStore(library).collectGarbage(contents, earlier).catch(() => undefined);
  return (await library.all<StoredImage>("images")).map(({ id }) => id);
}

describe("the pictures of earlier versions", () => {
  it("get a date that the classic design never finds old", async () => {
    const library = openLibrary();
    await library.put("images", picture("one", 72), picture("two", 72));
    const store = new ImageStore(library);
    await store.hold("![](attachment:one) and again ![](attachment:one), and ![](attachment:nowhere)");
    expect((await library.get<StoredImage>("images", "one"))?.createdAt).toBe(HELD);
    expect((await library.get<StoredImage>("images", "two"))?.createdAt).toBeLessThan(Date.now());
    // Shown by a version from before this was done: it gets the date now.
    await store.collectGarbage([], () => Promise.resolve(["![](attachment:one)", "![](attachment:two)"]));
    expect((await library.get<StoredImage>("images", "two"))?.createdAt).toBe(HELD);
  });

  it("go when the last version has gone, a day later", async () => {
    const library = openLibrary();
    const store = new ImageStore(library);
    const held: StoredImage = { ...picture("one", 0), createdAt: HELD };
    await library.put("images", held);
    await store.collectGarbage([], () => Promise.resolve([]));
    const left = await library.get<StoredImage>("images", "one");
    expect(Math.abs((left?.createdAt ?? 0) - Date.now())).toBeLessThan(5000);
    await library.put("images", picture("one", 25));
    await store.collectGarbage([], () => Promise.resolve([]));
    expect(await library.get<StoredImage>("images", "one")).toBeUndefined();
  });

  it("are not mistaken for the picture of the first document, which each design has for itself", async () => {
    const library = openLibrary();
    await library.put("images", picture("sample-notebook-de", 400), picture("sample-committee", 400));
    await new ImageStore(library).collectGarbage([], () => Promise.resolve([]));
    expect(await library.keys("images")).toEqual(["sample-notebook-de", "sample-committee"]);
  });
});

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
