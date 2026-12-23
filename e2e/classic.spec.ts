// One desk for both designs: they read and write the same documents. Runs with both designs behind the real web server.
import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { button, listen, open, stored } from "./both/steps";
import { take } from "./desk";
import { png } from "./samples";

type Doc = { id: string; title: string; content: string; sample?: boolean; folder?: string };

const typed = (page: Page): Locator => page.getByRole("textbox", { name: "Markdown source" });
/** The documents as the database holds them. */
const documents = async (page: Page): Promise<Doc[]> => JSON.parse((await stored(page))["database markdownpad docs"] ?? "[]") as Doc[];
const isStored = (page: Page, ...texts: string[]) => expect.poll(async () => (await documents(page)).map(({ content }) => content).sort()).toEqual([...texts].sort());

async function writeAtEnd(page: Page, words: string): Promise<void> {
  await typed(page).focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText(words);
}

test("a document goes on in the other design, and coming to look changes nothing", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/editor/", "classic");
  await typed(page).fill("# Trip\n\nPack the tent.\n");
  await isStored(page, "# Trip\n\nPack the tent.\n");
  const before = await stored(page);

  await open(page, "/editor/", "new");
  await expect(typed(page)).toHaveValue("# Trip\n\nPack the tent.\n");
  await page.waitForTimeout(1500);
  const after = await stored(page);
  for (const [name, value] of Object.entries(before)) expect(after[name], name).toBe(value);

  // Written on here, it is there with the new words, and the other way round. It stays one document.
  await writeAtEnd(page, "Ask about the ferry.\n");
  await isStored(page, "# Trip\n\nPack the tent.\nAsk about the ferry.\n");
  await open(page, "/editor/", "classic");
  await expect(typed(page)).toHaveValue("# Trip\n\nPack the tent.\nAsk about the ferry.\n");
  await writeAtEnd(page, "It leaves at noon.\n");
  await isStored(page, "# Trip\n\nPack the tent.\nAsk about the ferry.\nIt leaves at noon.\n");
  await open(page, "/editor/", "new");
  await expect(typed(page)).toHaveValue("# Trip\n\nPack the tent.\nAsk about the ferry.\nIt leaves at noon.\n");
  expect(await documents(page)).toHaveLength(1);
  expect(faults).toEqual([]);
});

test("what only the new design knows outlasts an edit in the classic one", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/editor/", "new");
  await typed(page).fill("# Ferry\n\nTimes.\n");
  await page.getByRole("button", { name: "Documents", exact: true }).click();
  const drawer = page.locator("#drawer");
  await drawer.getByRole("button", { name: "Actions for Ferry" }).click();
  await page.getByRole("menuitem", { name: "Move to a folder" }).click();
  await page.getByRole("dialog", { name: "Move to a folder" }).getByRole("textbox").fill("Trips");
  await page.keyboard.press("Enter");
  await expect(drawer.getByRole("button", { name: /^Trips/ })).toBeVisible();
  await expect.poll(async () => (await documents(page))[0].folder).toBe("Trips");

  await open(page, "/editor/", "classic");
  await writeAtEnd(page, "At noon.\n");
  await isStored(page, "# Ferry\n\nTimes.\nAt noon.\n");
  // One more, made there.
  await page.getByRole("button", { name: "New document" }).click();
  await typed(page).fill("# Tent\n\nTwo poles are missing.\n");
  await isStored(page, "# Ferry\n\nTimes.\nAt noon.\n", "# Tent\n\nTwo poles are missing.\n");

  await open(page, "/editor/", "new");
  await expect(typed(page)).toHaveValue("# Tent\n\nTwo poles are missing.\n");
  await expect(drawer.getByRole("button", { name: /^Trips/ })).toBeVisible();
  expect((await documents(page)).map(({ title, folder }) => `${folder ?? "-"} ${title}`).sort()).toEqual(["- Tent", "Trips Ferry"]);
  expect(faults).toEqual([]);
});

test("each design keeps its own first document and its own settings", async ({ page }) => {
  await open(page, "/editor/", "classic");
  await expect(typed(page)).toHaveValue(/^# Welcome to MarkdownPad/);
  await expect.poll(async () => (await documents(page)).length).toBe(1);
  const [sample] = await documents(page);
  expect(sample.sample).toBe(true);
  await page.getByRole("button", { name: "Hide sidebar" }).click();
  const settings = async () => (await stored(page))["local markdownpad:settings"];
  const mine = await settings();
  expect(mine).toContain('"sidebarOpen":false');

  await open(page, "/editor/", "new");
  await expect(typed(page)).toHaveValue(/^# Minutes of the punctuation committee/);
  await page.keyboard.press("Alt+5");
  await expect(page.locator(".deck-list .slide")).toHaveCount(5);
  await page.reload();
  await expect(page.locator(".deck-list .slide")).toHaveCount(5);
  expect(await settings()).toBe(mine);
  expect(await documents(page)).toEqual([sample]);

  await open(page, "/editor/", "classic");
  await expect(typed(page)).toHaveValue(/^# Welcome to MarkdownPad/);
  await expect(page.getByRole("button", { name: "Show sidebar" })).toBeVisible();
});

test("a picture that only an earlier version shows is still there after a visit to the classic design", async ({ page }) => {
  await open(page, "/editor/", "new");
  await typed(page).fill("# Album\n\n");
  const files = page.locator('input[type="file"]').first();
  const pictures = async () => (await stored(page))["database markdownpad images"] ?? "";
  const put = async (name: string) => {
    await typed(page).focus();
    await page.keyboard.press("Control+End");
    await files.setInputFiles(png(48, 32, undefined, name));
    await expect(typed(page)).toHaveValue(/attachment:[a-z0-9-]+\)$/);
  };
  await put("shown before.png");
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Version kept")).toBeVisible();
  // Taken out again, and another one put in and taken out without a version in between.
  await typed(page).fill("# Album\n\n");
  await put("never kept.png");
  await typed(page).fill("# Album\n\nEmpty for now.\n");
  await isStored(page, "# Album\n\nEmpty for now.\n");
  expect(await pictures()).toContain("shown before.png");
  expect(await pictures()).toContain("never kept.png");

  // Three days later the classic design clears away what no document shows.
  await page.clock.setFixedTime(new Date(Date.now() + 3 * 86_400_000));
  await open(page, "/editor/", "classic");
  await expect(typed(page)).toHaveValue("# Album\n\nEmpty for now.\n");
  await expect.poll(pictures).not.toContain("never kept.png");
  expect(await pictures()).toContain("shown before.png");

  await open(page, "/editor/", "new");
  await page.getByRole("button", { name: "Documents", exact: true }).click();
  await page.locator("#drawer").getByRole("tab", { name: "Versions" }).click();
  await page.locator("#drawer").getByRole("listitem").filter({ hasText: "Kept by hand" }).getByRole("button").first().click();
  await page.getByRole("button", { name: /^Restore/ }).first().click();
  await expect.poll(() => page.getByRole("region", { name: "Preview" }).locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(48);
});

test("the earlier versions of a document that is deleted in the classic design go with it, once it is too late to take that back", async ({ page }) => {
  const faults = listen(page);
  const versions = async () => (await stored(page))["database markdownpad-history versions"] ?? "";
  await open(page, "/editor/", "new");
  await typed(page).fill("# Plan\n\nNobody may know this.\n");
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Version kept")).toBeVisible();
  expect(await versions()).toContain("Nobody may know this");
  await isStored(page, "# Plan\n\nNobody may know this.\n");

  await open(page, "/editor/", "classic");
  await page.getByRole("button", { name: "Actions for Plan" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await isStored(page, "");

  // The deletion can still be taken back there, so for now it is only noted.
  await open(page, "/editor/", "new");
  await expect(typed(page)).toHaveValue("");
  const missed = () => page.evaluate(() => localStorage.getItem("markdownpad:missed"));
  await expect.poll(missed).not.toBeNull();
  expect(await versions()).toContain("Nobody may know this");

  // A day later.
  await page.evaluate(() => {
    const since = JSON.parse(localStorage.getItem("markdownpad:missed") ?? "{}") as Record<string, number>;
    localStorage.setItem("markdownpad:missed", JSON.stringify(Object.fromEntries(Object.entries(since).map(([id, at]) => [id, at - 25 * 3_600_000]))));
  });
  await page.reload();
  await expect.poll(versions).not.toContain("Nobody may know this");
  await expect.poll(missed).toBeNull();
  expect(faults).toEqual([]);
});

test("a classic tab that was left open writes over nothing that was written here", async ({ page, context }) => {
  await open(page, "/editor/", "classic");
  await typed(page).fill("Dear reader,\n");
  await isStored(page, "Dear reader,\n");
  const here = await context.newPage();
  await open(here, "/editor/", "new");
  await expect(typed(here)).toHaveValue("Dear reader,\n");
  await writeAtEnd(here, "this was written in the new design.\n");
  await isStored(here, "Dear reader,\nthis was written in the new design.\n");

  // The other tab does not know of it, and stores its own text.
  await writeAtEnd(page, "And this in the tab from before.\n");
  // The other window may have put both together already, before anybody looks.
  await expect.poll(async () => (await documents(page)).map(({ content }) => content).join("|")).toContain("And this in the tab from before.");
  // Someone comes back to the window.
  await here.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(typed(here)).toHaveValue("Dear reader,\nAnd this in the tab from before.\nthis was written in the new design.\n");
  await isStored(here, "Dear reader,\nAnd this in the tab from before.\nthis was written in the new design.\n");
});

test("what was written here outlasts a classic tab that writes over it after this one was closed", async ({ page, context }) => {
  await open(page, "/editor/", "classic");
  await typed(page).fill("Dear reader,\n");
  await isStored(page, "Dear reader,\n");
  const here = await context.newPage();
  await open(here, "/editor/", "new");
  await expect(typed(here)).toHaveValue("Dear reader,\n");
  await writeAtEnd(here, "this was written in the new design.\n");
  await isStored(here, "Dear reader,\nthis was written in the new design.\n");
  // Closed with the cross on its tab.
  await Promise.all([here.waitForEvent("close"), here.close({ runBeforeUnload: true })]);

  // The classic tab still has its own text, and stores that.
  await writeAtEnd(page, "And this in the tab from before.\n");
  await isStored(page, "Dear reader,\nAnd this in the tab from before.\n");

  // On the next visit the app says so, and has the other text.
  const back = await context.newPage();
  await open(back, "/editor/", "new");
  await expect(typed(back)).toHaveValue("Dear reader,\nAnd this in the tab from before.\n");
  const message = back.getByText("This document was changed in another tab, too");
  await expect(message).toBeVisible();
  await back.getByRole("button", { name: "Show versions" }).click();
  await back.locator("#drawer").getByRole("listitem").filter({ hasText: "Written in another tab" }).getByRole("button").first().click();
  await back.getByRole("button", { name: /^Restore/ }).first().click();
  await expect(typed(back)).toHaveValue("Dear reader,\nthis was written in the new design.\n");

  // Whoever goes on in the classic design from there, and takes something out, is not told anything.
  await isStored(back, "Dear reader,\nthis was written in the new design.\n");
  await open(back, "/editor/", "classic");
  await typed(back).fill("Dear reader,\n");
  await isStored(back, "Dear reader,\n");
  await open(back, "/editor/", "new");
  await expect(typed(back)).toHaveValue("Dear reader,\n");
  await back.waitForTimeout(2000);
  await expect(message).toHaveCount(0);
});

test("on a phone the typed side of the classic editor ends where the page begins", async ({ page }) => {
  for (const [width, height] of [[390, 844], [360, 740], [320, 568]] as const) {
    await page.setViewportSize({ width, height });
    await open(page, "/editor/", "classic");
    const typedEnds = await typed(page).evaluate((area) => area.getBoundingClientRect().bottom);
    const pageBegins = await page.getByRole("region", { name: "Preview" }).first().evaluate((side) => side.getBoundingClientRect().top);
    expect(typedEnds, `${width} px wide`).toBeLessThanOrEqual(pageBegins + 1);
  }
});

test("whoever changes the design in the middle of a word takes it along", async ({ page, context }) => {
  await open(page, "/editor/", "classic");
  const keeps = await page.locator("script[data-keeps]").count();
  await typed(page).fill("# Note\n\n");
  await isStored(page, "# Note\n\n");
  await typed(page).focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("half a wo");
  const other = button(page, "classic").filter({ visible: true }).first();
  let there = page;
  if (keeps) await other.click();
  else [there] = await Promise.all([context.waitForEvent("page"), other.click()]);
  await expect(typed(there)).toHaveValue("# Note\n\nhalf a wo");
  await isStored(there, "# Note\n\nhalf a wo");
});

const PHONE = "Phone of Anna";
/** A small photo as a phone makes it: 300 by 200, stored lying on its side, with a note that says so and names the phone. */
async function photoOf(page: Page): Promise<Buffer> {
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 300;
    canvas.height = 200;
    const pen = canvas.getContext("2d");
    for (let i = 0; pen && i < 60; i += 1) {
      pen.fillStyle = `hsl(${i * 6} 60% 50%)`;
      pen.fillRect(i * 5, 0, 5, 200);
    }
    return canvas.toDataURL("image/jpeg", 0.8).split(",")[1];
  });
  const name = Buffer.from(`${PHONE}\0`, "latin1");
  const fields = [0, 0, 0, 8, 0, 2, 0x01, 0x0f, 0, 2, 0, 0, 0, name.length, 0, 0, 0, 38, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
  const note = Buffer.concat([Buffer.from("Exif\0\0MM\0*", "latin1"), Buffer.from(fields), name]);
  const plain = Buffer.from(data, "base64");
  return Buffer.concat([plain.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, note.length + 2]), note, plain.subarray(2)]);
}
/** A file and all the pictures that are packed inside it. */
const opened = (file: Buffer): Buffer[] => [file, ...[...file.toString("latin1").matchAll(/base64,([A-Za-z0-9+/=]+)/g)].map(([, data]) => Buffer.from(data, "base64"))];
/** The photos in a file that goes to others, as large as they are shown. None of them may name the phone. */
async function shownIn(page: Page, file: Buffer): Promise<number[][]> {
  const parts = opened(file);
  expect(parts.filter((part) => part.includes(PHONE))).toHaveLength(0);
  const photos = parts.filter((part) => part.subarray(0, 3).toString("hex") === "ffd8ff").map((part) => part.toString("base64"));
  return page.evaluate((all) => Promise.all(all.map(async (one) => {
    const image = new Image();
    image.src = `data:image/jpeg;base64,${one}`;
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  })), photos);
}

test("a photo leaves the name of the phone behind in both designs, also one that was stored by an earlier version", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/editor/", "classic");
  const photo = await photoOf(page);
  await typed(page).fill("# Porch\n\n");
  await typed(page).focus();
  await page.keyboard.press("Control+End");
  await page.locator('input[type="file"][accept^="image"]').first().setInputFiles({ name: "porch.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(typed(page)).toHaveValue(/!\[porch\]\(attachment:[a-z0-9-]+\)$/);
  const save = async (act: () => Promise<void>): Promise<Buffer> => {
    const [download] = await Promise.all([page.waitForEvent("download"), act()]);
    return readFileSync(await download.path());
  };
  const there = (name: RegExp) => save(async () => {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.getByRole("menuitem", { name }).click();
  });
  expect(await shownIn(page, await there(/^Standalone HTML/))).toEqual([[200, 300]]);

  // Earlier versions stored a photo as it came.
  const swap = (data: string | null) => page.evaluate(async (bytes) => {
    const database = await new Promise<IDBDatabase>((done, failed) => {
      const asked = indexedDB.open("markdownpad");
      asked.onsuccess = () => done(asked.result);
      asked.onerror = () => failed(asked.error);
    });
    const images = database.transaction("images", "readwrite").objectStore("images");
    const all = await new Promise<{ id: string; name: string; blob: Blob }[]>((done) => {
      const asked = images.getAll();
      asked.onsuccess = () => done(asked.result);
    });
    const one = all.find(({ name }) => name === "porch.jpg");
    if (one && bytes) {
      const put = images.put({ ...one, blob: new Blob([Uint8Array.from(atob(bytes), (letter) => letter.charCodeAt(0))], { type: "image/jpeg" }) });
      await new Promise((done) => {
        put.onsuccess = done;
      });
    }
    database.close();
    return one ? new TextDecoder("latin1").decode(await one.blob.arrayBuffer()) : "";
  }, data);
  await open(page, "/privacy/", "classic");
  expect(await swap(photo.toString("base64"))).not.toContain(PHONE);
  expect(await swap(null)).toContain(PHONE);

  await open(page, "/editor/", "classic");
  await expect(typed(page)).toHaveValue(/^# Porch/);
  expect(await shownIn(page, await there(/^Standalone HTML/))).toEqual([[200, 300]]);
  expect(await shownIn(page, await there(/^Markdown file/))).toEqual([[200, 300]]);
  await open(page, "/editor/", "new");
  await expect(typed(page)).toHaveValue(/^# Porch/);
  for (const kind of [/Web page/, /Slides/, /Markdown file/]) expect(await shownIn(page, await save(() => take(page, kind)))).toEqual([[200, 300]]);
  expect(faults).toEqual([]);
});
