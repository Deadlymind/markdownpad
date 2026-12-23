import { describe, expect, it } from "vitest";
import type { Doc } from "./doc-store";
import { HistoryStore, outdated, type Reason, type Version, writtenOver } from "./history";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// Noon where this runs, so that a few hours back is still the same day.
const now = new Date(2026, 4, 20, 12).getTime();

const version = (age: number, name?: string, reason: Reason = "pause"): Version => ({ id: `v${age}${name ?? ""}`, doc: "d", at: now - age, title: "", content: String(age), reason, ...(name ? { name } : {}) });
const left = (versions: Version[]) => {
  const gone = new Set(outdated(versions, now));
  return versions.filter((one) => !gone.has(one)).map(({ at }) => now - at);
};

describe("outdated", () => {
  it("keeps everything of the last hour", () => {
    const ages = [0, 1, 2, 10, 45, 59].map((minutes) => minutes * MINUTE);
    expect(left(ages.map((age) => version(age)))).toEqual(ages);
  });

  it("keeps the last version of every hour, then of every day", () => {
    const hours = [2 * HOUR + 10 * MINUTE, 2 * HOUR + 50 * MINUTE, 5 * HOUR + MINUTE];
    const days = [2 * DAY + HOUR, 2 * DAY + 5 * HOUR, 9 * DAY];
    expect(left([...hours, ...days].map((age) => version(age)))).toEqual([hours[0], hours[2], days[0], days[2]]);
  });

  it("counts the days as the clock on the wall does", () => {
    const at = (day: number, hour: number) => now - new Date(2026, 4, day, hour).getTime();
    // Just after midnight and just before it are two days, wherever this runs.
    const ages = [at(18, 23), at(18, 1), at(17, 23), at(17, 0)];
    expect(left(ages.map((age) => version(age)))).toEqual([ages[0], ages[2]]);
  });

  it("would rather keep what was kept by hand, or comes from another tab", () => {
    const day = 3 * DAY;
    expect(left([version(day), version(day + HOUR, undefined, "asked"), version(day + 2 * HOUR, undefined, "asked"), version(day + 3 * HOUR, undefined, "before")])).toEqual([day + HOUR]);
    const [ten, twenty] = [5 * HOUR + 10 * MINUTE, 5 * HOUR + 20 * MINUTE];
    expect(left([version(ten), version(twenty, undefined, "elsewhere")])).toEqual([twenty]);
  });

  it("never lets go of a version with a name", () => {
    expect(outdated([version(400 * DAY, "Sent to the printer"), version(400 * DAY + HOUR), version(400 * DAY + 2 * HOUR)], now)).toHaveLength(1);
  });

  it("keeps no more than sixty without a name", () => {
    expect(left(Array.from({ length: 90 }, (_, index) => version(index * DAY)))).toHaveLength(60);
  });
});

const letter = (content: string, more: Partial<Doc> = {}): Doc => ({ id: "d", title: "Letter", autoTitle: true, content, createdAt: 1, updatedAt: 50, ...more });

describe("writtenOver", () => {
  const written: Version = { id: "v", doc: "d", at: 100, title: "Letter", content: "Dear reader, written here.", reason: "pause", here: 20 };

  it("knows a tab that has not seen the version by the time it hands on", () => {
    expect(writtenOver([written], letter("Dear reader, and there.", { here: 10 }))).toBe(written);
    // The classic design alone has never set one.
    expect(writtenOver([written], letter("Dear reader, and there."))).toBe(written);
  });

  it("is not what someone has taken out on purpose", () => {
    expect(writtenOver([written], letter("Dear reader,", { here: 20 }))).toBe(null);
    expect(writtenOver([written], letter("Something else", { here: 30 }))).toBe(null);
  });

  it("does not matter where no word is missing, or nothing was kept", () => {
    expect(writtenOver([written], letter("Dear reader, written here. And there."))).toBe(null);
    expect(writtenOver([], letter("Dear reader,"))).toBe(null);
  });
});

describe("what a page leaves behind when it closes", () => {
  /** Like localStorage. `full` has no room for anything. */
  const shelf = (full = false) => {
    const items = new Map<string, string>();
    return {
      items,
      get length() {
        return items.size;
      },
      key: (index: number) => [...items.keys()][index] ?? null,
      getItem: (key: string) => items.get(key) ?? null,
      removeItem: (key: string) => void items.delete(key),
      setItem: (key: string, value: string) => {
        if (full) throw new Error("Full");
        items.set(key, value);
      },
    };
  };

  it("lies there at once, until the database has it", async () => {
    const place = shelf();
    const history = new HistoryStore(() => place);
    history.leave(letter("The last word."), "pause");
    expect([...place.items.values()].map((raw) => (JSON.parse(raw) as Version).content)).toEqual(["The last word."]);
    expect((await history.forget("d")).map(({ content }) => content)).toEqual(["The last word."]);
    expect(place.items.size).toBe(0);
  });

  it("is a version on the next visit, and nothing else is touched", async () => {
    const place = shelf();
    place.items.set("markdownpad:version.v", JSON.stringify({ id: "v", doc: "d", at: 100, title: "Letter", content: "The last word.", reason: "pause" }));
    place.items.set("markdownpad:version.w", "{");
    place.items.set("markdownpad:last.d.1", "stays");
    const history = new HistoryStore(() => place);
    history.show("d");
    expect((await history.forget("d")).map(({ id, content }) => [id, content])).toEqual([["v", "The last word."]]);
    expect([...place.items.keys()]).toEqual(["markdownpad:last.d.1"]);
  });

  it("is there once, though the page ended before it could clear up", async () => {
    const place = shelf();
    const history = new HistoryStore(() => place);
    const start = Date.now() - 1000;
    const left: Version = { id: "v", doc: "d", at: start, title: "Letter", content: "The last word.", reason: "pause" };
    await history.put([left]);
    await history.keep(letter("A later one."), "pause", start + 100);
    place.items.set("markdownpad:version.v", JSON.stringify(left));
    history.show("d");
    expect((await history.forget("d")).map(({ content }) => content)).toEqual(["A later one.", "The last word."]);
    expect(place.items.size).toBe(0);
  });

  it("goes to the database where there is no other room", async () => {
    const history = new HistoryStore(() => shelf(true));
    history.leave(letter("The last word."), "pause");
    expect((await history.forget("d")).map(({ content }) => content)).toEqual(["The last word."]);
  });

  it("outlasts a tab that writes over it, which is told once", async () => {
    const history = new HistoryStore(() => shelf());
    // All of it in the last second, so that nothing is thinned out yet.
    const start = Date.now() - 1000;
    await history.keep(letter("Dear reader,", { here: 10 }), "before", start);
    await history.keep(letter("Dear reader, written here.", { here: 20 }), "pause", start + 100);
    const there = letter("Dear reader, and there.", { here: 10, updatedAt: start + 200 });
    expect(await history.check(there)).toBe(true);
    expect(await history.check(there)).toBe(false);
    expect((await history.forget("d")).map(({ at, content, reason }) => [at - start, content, reason])).toEqual([
      [200, "Dear reader, and there.", "before"],
      [100, "Dear reader, written here.", "elsewhere"],
      [0, "Dear reader,", "before"],
    ]);
  });
});

describe("the versions of a document that the classic design has deleted", () => {
  const items = new Map<string, string>();
  const place = { length: 0, key: () => null, getItem: (key: string) => items.get(key) ?? null, removeItem: (key: string) => void items.delete(key), setItem: (key: string, value: string) => void items.set(key, value) };
  const old = (id: string, doc: string, content: string): Version => ({ id, doc, at: now - 3 * DAY, title: "", content, reason: "pause" });
  const filled = async (shelf = place) => {
    items.clear();
    const history = new HistoryStore(() => shelf);
    await history.put([old("v", "a", "Gone, first"), { ...old("w", "a", "Gone, then"), name: "Good" }]);
    await history.put([old("x", "b", "Stays")]);
    return history;
  };
  const all = ["Gone, first", "Gone, then", "Stays"];

  it("go when it has been missed for a day, those with a name too, and no others", async () => {
    const history = await filled();
    await history.sweep(new Set(["b"]), now);
    await history.sweep(new Set(["b"]), now + DAY - 1);
    expect(await history.contents()).toEqual(all);
    await history.sweep(new Set(["b"]), now + DAY);
    expect(await history.contents()).toEqual(["Stays"]);
    await history.sweep(new Set(["b"]), now + DAY);
    expect(items.size).toBe(0);
  });

  it("stay when it comes back, and the day begins anew if it goes once more", async () => {
    const history = await filled();
    await history.sweep(new Set(["b"]), now);
    await history.sweep(new Set(["a", "b"]), now + DAY);
    await history.sweep(new Set(["b"]), now + 2 * DAY);
    expect(await history.contents()).toEqual(all);
  });

  it("stay where nothing can be written down", async () => {
    const full = () => {
      throw new Error("Full");
    };
    const history = await filled({ ...place, setItem: full });
    for (const days of [0, 9]) await history.sweep(new Set(["b"]), now + days * DAY).catch(() => undefined);
    expect(await history.contents()).toEqual(all);
  });
});
