import { describe, expect, it } from "vitest";
import { exportMarkdown, importMarkdown } from "./pictures";

const cat = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
const dog = "data:image/png;base64,iVBORw0KGgo=";
const shelf = { dataUrl: (id: string) => (id === "cat" ? Promise.resolve(cat) : id === "dog" ? Promise.resolve(dog) : id === "broken" ? Promise.reject(new Error("unreadable")) : Promise.resolve(null)) };
const out = (text: string) => exportMarkdown(text, shelf);

describe("a text that leaves", () => {
  it("is not touched when it has no pictures", async () => {
    expect(await out("# Plain\n\nWords, and [a link](https://example.org).  \n\n\n")).toBe("# Plain\n\nWords, and [a link](https://example.org).  \n\n\n");
  });

  it("carries every picture once, at its end", async () => {
    expect(await out("![Cat](attachment:cat) and ![Dog](<attachment:dog>)\n\n![Again](attachment:cat)\n")).toBe(`![Cat][image-cat] and ![Dog][image-dog]\n\n![Again][image-cat]\n\n[image-cat]: ${cat}\n[image-dog]: ${dog}\n`);
  });

  it("keeps the titles of its pictures", async () => {
    expect(await out("![Cat](attachment:cat \"On the table\") ![Cat](attachment:cat) ![Cat](attachment:cat 'Off it') ![Cat](attachment:cat)")).toBe(`![Cat][image-cat] ![Cat][image-cat-2] ![Cat][image-cat-3] ![Cat][image-cat-2]\n\n[image-cat]: ${cat} "On the table"\n[image-cat-2]: ${cat}\n[image-cat-3]: ${cat} 'Off it'\n`);
  });

  it("carries pictures that are named elsewhere or have a size", async () => {
    expect(await out('![Cat][c]\n\n[c]: attachment:cat "Tom"\n\n<img width="40" src="attachment:dog">\n')).toBe(`![Cat][c]\n\n[c]: ${cat} "Tom"\n\n<img width="40" src="${dog}">\n`);
  });

  it("leaves a picture that is gone as it was written", async () => {
    expect(await out("![Lost](attachment:gone) ![Broken](attachment:broken \"Yes\")\n")).toBe('![Lost](attachment:gone) ![Broken](attachment:broken "Yes")\n');
    expect(await out("![Lost](attachment:gone) ![Cat](attachment:cat)")).toBe(`![Lost](attachment:gone) ![Cat][image-cat]\n\n[image-cat]: ${cat}\n`);
  });
});

/** A store that writes down what it was given. */
function empty(there: Record<string, string> = {}) {
  const added: string[] = [];
  const add = (blob: Blob, _name: string, id = `p${added.length + 1}`) => {
    added.push(`${id} ${blob.type}`);
    return Promise.resolve(id);
  };
  return { added, add, dataUrl: (id: string) => Promise.resolve(there[id] ?? null) };
}

describe("a text that comes in", () => {
  it("has its pictures stored, each once", async () => {
    const store = empty();
    const source = `![Cat](${cat}) ![Dog][d]\n\n[d]: ${dog} "Rex"\n[e]: ${cat}\n`;
    expect(await importMarkdown(source, store)).toBe('![Cat](attachment:p1) ![Dog][d]\n\n[d]: attachment:p2 "Rex"\n[e]: attachment:p1\n');
    expect(store.added).toEqual(["p1 image/gif", "p2 image/png"]);
  });

  it("is the same as before it left", async () => {
    const text = "# Pets\n\n![Cat](attachment:cat \"It's $& on the table\") and ![Dog](attachment:dog)\n\n- ![](attachment:cat)\n";
    const store = empty();
    expect(await importMarkdown(await out(text), store)).toBe(text);
    expect(store.added).toEqual(["cat image/gif", "dog image/png"]);
    // Where the pictures still are, they are not stored again.
    const home = empty({ cat, dog });
    expect(await importMarkdown(await out(text), home)).toBe(text);
    expect(home.added).toEqual([]);
  });

  it("never takes the place of another picture", async () => {
    const store = empty({ cat: dog });
    expect(await importMarkdown(await out("![Cat](attachment:cat)\n"), store)).toBe("![Cat](attachment:p1)\n");
  });

  it("keeps the name of a picture that is used in another way", async () => {
    expect(await importMarkdown(`${await out("![Cat](attachment:cat)\n")}\nSee [image-cat].\n`, empty())).toBe("![Cat](attachment:cat)\n\n[image-cat]: attachment:cat\n\nSee [image-cat].\n");
  });

  it("stays as it is when nothing can be stored", async () => {
    const store = { ...empty(), add: () => Promise.reject(new Error("full")) };
    expect(await importMarkdown(`![Cat](${cat})`, store)).toBe(`![Cat](${cat})`);
    expect(await importMarkdown("No pictures", store)).toBe("No pictures");
  });
});
