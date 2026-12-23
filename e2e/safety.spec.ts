// Nobody loses a word: when the page closes at once, when two tabs hold the same document, when the browser refuses.
import { expect, type Locator, type Page, test } from "@playwright/test";
import { after, drawer, openEditor, printed, typed } from "./desk";
import { settle, shoot, sizes, watch } from "./site";

test.use({ viewport: sizes.desktop });

/**
 * From the moment a page closes, its database takes nothing any more. A browser that ends a page at once
 * does the same. It has to be there before the app is, so that it hears of the closing first.
 */
const refuse = (page: Page) =>
  page.addInitScript(() => {
    window.addEventListener("pagehide", () => {
      const no = () => {
        throw new DOMException("The page is closing", "InvalidStateError");
      };
      IDBDatabase.prototype.transaction = no;
      IDBFactory.prototype.open = no;
    });
  });

/** Changes the text and leaves in the same moment, long before the pause after which it is saved. */
async function leaveWith(page: Page, text: Locator, change: string): Promise<void> {
  const left = text.evaluate((area: HTMLTextAreaElement, words) => {
    area.setRangeText(words, area.value.length, area.value.length, "end");
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
    location.reload();
  }, change);
  await Promise.all([page.waitForEvent("load"), left.catch(() => undefined)]);
}

/** The texts of all documents, or of all versions, as the database holds them. */
const stored = (page: Page, database = "markdownpad", store = "docs"): Promise<string[]> =>
  page.evaluate(
    ([name, shelf]) =>
      new Promise<string[]>((resolve, reject) => {
        const opening = indexedDB.open(name);
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const reading = opening.result.transaction(shelf).objectStore(shelf).getAll();
          reading.onsuccess = () => {
            opening.result.close();
            resolve(reading.result.map(({ content }: { content: string }) => content));
          };
        };
      }),
    [database, store],
  );
const notes = (page: Page): Promise<string[]> => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("markdownpad:last.")));

test("keeps the last words when the database refuses everything from the moment the page closes", async ({ page }) => {
  await refuse(page);
  const text = await openEditor(page);
  await text.fill("# Letter\n\nDear reader,");
  await expect.poll(() => stored(page)).toEqual(["# Letter\n\nDear reader,"]);
  await leaveWith(page, text, " this was the last word.");
  await expect(typed(page)).toHaveValue("# Letter\n\nDear reader, this was the last word.");
  // From there it goes where everything else is, and nothing stays behind.
  await expect.poll(() => stored(page)).toEqual(["# Letter\n\nDear reader, this was the last word."]);
  await expect.poll(() => notes(page)).toEqual([]);

  // A document that has never been stored.
  const list = await drawer(page, "Documents");
  await list.getByRole("button", { name: "New document" }).click();
  await page.getByRole("menuitem", { name: /^Empty/ }).click();
  await expect(typed(page)).toHaveValue("");
  await leaveWith(page, typed(page), "# Brand new\n\nGone at once.");
  await expect(typed(page)).toHaveValue("# Brand new\n\nGone at once.");
  await expect(page.getByLabel("Document title")).toHaveValue("Brand new");
  await expect.poll(async () => (await stored(page)).length).toBe(2);

  // Deleted, and the page closed with it.
  await drawer(page, "Documents");
  await list.getByRole("button", { name: "Actions for Brand new" }).click();
  const gone = page.getByRole("menuitem", { name: "Delete" }).evaluate((item: HTMLElement) => {
    item.click();
    location.reload();
  });
  await Promise.all([page.waitForEvent("load"), gone.catch(() => undefined)]);
  await expect(typed(page)).toHaveValue(/last word\.$/);
  await expect.poll(async () => (await stored(page)).length).toBe(1);
});

test("the text a page closes with is a version, though the database refuses everything from that moment", async ({ page }) => {
  await refuse(page);
  const text = await openEditor(page);
  const versions = () => stored(page, "markdownpad-history", "versions");
  await text.fill("# Letter\n\nDear reader,\n");
  await expect.poll(() => stored(page)).toEqual(["# Letter\n\nDear reader,\n"]);
  // Long before the pause after which a version is kept.
  expect(await versions()).not.toContain("# Letter\n\nDear reader,\n");
  await Promise.all([page.waitForEvent("load"), page.evaluate(() => location.reload()).catch(() => undefined)]);
  await expect.poll(versions).toContain("# Letter\n\nDear reader,\n");
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("markdownpad:version.")))).toEqual([]);
  await expect(typed(page)).toHaveValue("# Letter\n\nDear reader,\n");
  await expect(page.getByText("This document was changed in another tab, too")).toHaveCount(0);
});

test("a link to another page of the app leaves a version behind, too", async ({ page }) => {
  await (await openEditor(page)).fill("# Letter\n\nDear reader,\n");
  await page.getByRole("link", { name: "MarkdownPad home" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator(".desk")).toHaveCount(0);
  await expect.poll(() => stored(page, "markdownpad-history", "versions")).toContain("# Letter\n\nDear reader,\n");
});

test("keeps the last words of a very long text, too", async ({ page }) => {
  test.setTimeout(90_000);
  await refuse(page);
  const text = await openEditor(page);
  // The place for last words takes about five million letters. Here it is nearly full, so that only the change finds room.
  await page.evaluate(() => localStorage.setItem("filler", "x".repeat(4_900_000)));
  const long = `# Long\n\n${"One more line of a book that nobody has finished yet.\n".repeat(9_300)}`;
  await text.evaluate((area: HTMLTextAreaElement, words) => {
    area.value = words;
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
  }, long);
  await expect.poll(async () => (await stored(page))[0].length, { timeout: 30_000 }).toBe(long.length);
  await leaveWith(page, text, "The end.");
  await expect(typed(page)).toBeAttached({ timeout: 30_000 });
  expect(await typed(page).evaluate((area: HTMLTextAreaElement) => [area.value.length, area.value.slice(-26)])).toEqual([long.length + 8, "has finished yet.\nThe end."]);
});

test("a tab that closes at once tells the other one what it had", async ({ page, context }) => {
  const here = await openEditor(page);
  await here.fill("# Two windows\n\nOne text.\n");
  const other = await context.newPage();
  await refuse(other);
  await other.setViewportSize(sizes.desktop);
  const there = await openEditor(other);
  await expect(there).toHaveValue("# Two windows\n\nOne text.\n");
  await there.evaluate((area: HTMLTextAreaElement) => {
    area.setRangeText("Said on the way out.\n", area.value.length, area.value.length, "end");
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
    location.href = "about:blank";
  }).catch(() => undefined);
  await expect(here).toHaveValue("# Two windows\n\nOne text.\nSaid on the way out.\n");
  await expect.poll(() => stored(page)).toEqual(["# Two windows\n\nOne text.\nSaid on the way out.\n"]);
});

test("two tabs that write in the same document at the same time lose nothing", async ({ page, context }) => {
  test.setTimeout(60_000);
  const problems = watch(page);
  const here = await openEditor(page);
  await here.fill("# Four hands\n\nMiddle.\n");
  const other = await context.newPage();
  await other.setViewportSize(sizes.desktop);
  const loud = watch(other);
  const there = await openEditor(other);
  await expect(there).toHaveValue("# Four hands\n\nMiddle.\n");

  const sentence = "every word that is written in this window has to stay where it was written ".split(/(?<= )/);
  const write = async (on: Page, pause: number, mark: string) => {
    for (const word of sentence) {
      await on.keyboard.type(`${mark}${word}`, { delay: 35 });
      await on.waitForTimeout(pause);
    }
  };
  await after(here, "Middle.\n");
  await after(there, "# Four hands");
  await other.keyboard.type(" ");
  // The pauses are about as long as it takes to save, so that both save, hear of it and write all at once.
  await Promise.all([write(page, 430, "a"), write(other, 370, "b")]);
  const marked = (mark: string) => sentence.map((word) => mark + word).join("");
  const both = `# Four hands ${marked("b")}\n\nMiddle.\n${marked("a")}`;
  await expect(here).toHaveValue(both);
  await expect(there).toHaveValue(both);
  await expect.poll(() => stored(page)).toEqual([both]);
  await expect(printed(other).getByRole("heading", { level: 1 })).toContainText("bevery bword");
  await expect(page.getByText("This document was changed in another tab, too")).toHaveCount(0);
  expect(problems).toEqual([]);
  expect(loud).toEqual([]);
});

test("a document that is deleted elsewhere stays where someone is writing in it", async ({ page, context }) => {
  const here = await openEditor(page);
  await here.fill("# Half a page\n\nBegun.\n");
  const other = await context.newPage();
  await other.setViewportSize(sizes.desktop);
  const there = await openEditor(other);
  await expect(there).toHaveValue("# Half a page\n\nBegun.\n");
  const list = await drawer(page, "Documents");
  await list.getByRole("button", { name: "Actions for Half a page" }).click();
  await after(there, "Begun.\n");
  await other.keyboard.type("And ");
  const typing = other.keyboard.type("going on without looking up, until the end of the line is reached.", { delay: 40 });
  await page.waitForTimeout(300);
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(other.getByText("“Half a page” was deleted in another tab")).toBeVisible();
  await typing;
  const whole = "# Half a page\n\nBegun.\nAnd going on without looking up, until the end of the line is reached.";
  await expect(there).toHaveValue(whole);
  await expect.poll(() => stored(other)).toContain(whole);
  await expect(list.getByRole("button", { name: /^Half a page/ })).toBeVisible();
});

test("clearing everything leaves nothing behind, though another tab was writing", async ({ page, context }) => {
  const text = await openEditor(page);
  await text.fill("# A secret\n\nNobody");
  await expect.poll(() => stored(page)).toEqual(["# A secret\n\nNobody"]);
  const other = await context.newPage();
  await other.setViewportSize(sizes.desktop);
  await other.goto("/privacy/");
  await settle(other);
  await other.getByRole("button", { name: "Clear saved work" }).click();
  await page.keyboard.press("Control+End");
  const typing = page.keyboard.type(" but you know of it, and that goes on for a while yet.", { delay: 30 }).catch(() => undefined);
  await other.getByRole("dialog", { name: "Clear all saved work?" }).getByRole("button", { name: "Clear saved work" }).click();
  await expect(other.getByText("All saved work is gone from this browser.")).toBeVisible();
  await typing;
  // The other tab starts from the beginning.
  await expect(typed(page)).toHaveValue(/^# Minutes of the punctuation committee/);
  expect((await stored(page)).join("\n")).not.toContain("secret");
  expect((await stored(page, "markdownpad-history", "versions")).join("\n")).not.toContain("secret");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("secret");
});

test("says when a change cannot be saved, and tries again by itself", async ({ page }) => {
  const text = await openEditor(page);
  const state = page.locator(".status-saved");
  await expect(state).toHaveText("Saved in this browser");
  await page.evaluate(() => {
    const real = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
    (window as Window & { mend?: () => void }).mend = () => {
      IDBDatabase.prototype.transaction = real;
    };
  });
  await text.press("Control+End");
  await page.keyboard.type("Nowhere to go.");
  // It does not say "saved" before it is.
  await expect(state).toHaveText("Saving…");
  await expect(state).toHaveText("The last change could not be saved");
  await shoot(page, "markdownpad-unsaved");
  await page.setViewportSize(sizes.phone);
  await expect(state).toBeVisible();
  await shoot(page, "markdownpad-phone-unsaved");
  await page.evaluate(() => (window as Window & { mend?: () => void }).mend?.());
  await expect(state).toHaveText("Saved in this browser", { timeout: 15_000 });
  expect((await stored(page)).join("\n")).toContain("Nowhere to go.");
});

test("the home page keeps what is written there, and the editor takes it over once", async ({ page }) => {
  const problems = watch(page);
  const hero = page.locator(".hero");
  const box = hero.getByRole("textbox", { name: "Markdown source" });
  const open = async () => {
    await page.goto("/");
    await expect(page.locator("[role=slider][aria-label='Line between the Markdown and the page']")).toHaveAttribute("aria-valuenow", "45");
    await settle(page, 600);
  };
  await open();
  const first = await box.inputValue();
  await box.fill("# Written on the way in\n\nAnd **not** in the editor.\n");
  // Someone goes to look at the questions, or loads the page again.
  await page.goto("/faq/");
  await open();
  await expect(box).toHaveValue("# Written on the way in\n\nAnd **not** in the editor.\n");
  await expect(hero.locator(".live-page h1")).toHaveText("Written on the way in");
  await expect(page.locator(".proofs .proof-paper .md-h1")).toHaveText("Written on the way in");

  await hero.getByRole("link", { name: "Open this in the editor" }).click();
  await expect(typed(page)).toHaveValue("# Written on the way in\n\nAnd **not** in the editor.\n");
  await expect.poll(() => stored(page)).toContain("# Written on the way in\n\nAnd **not** in the editor.\n");
  await expect.poll(() => page.evaluate(() => [localStorage.getItem("markdownpad:home"), localStorage.getItem("markdownpad:handover")])).toEqual([null, null]);
  await typed(page).press("Control+End");
  await page.keyboard.type("More.");
  await expect.poll(async () => (await stored(page)).join("\n")).toContain("More.");
  await page.reload();
  await expect(typed(page)).toHaveValue(/More\.$/);
  expect(await stored(page)).toHaveLength(2);
  // The text lives in the editor now, and the home page shows the first one again.
  await open();
  await expect(box).toHaveValue(first);
  expect(problems).toEqual([]);
});

test("a picture that this browser cannot show is not taken in", async ({ page }) => {
  await openEditor(page);
  const before = await typed(page).inputValue();
  await page.locator('input[type="file"]').first().setInputFiles({ name: "IMG_0412.heic", mimeType: "image/heic", buffer: Buffer.from("\0\0\0\x18ftypheic\0\0\0\0mif1heic") });
  await expect(page.getByText("IMG_0412.heic cannot be shown here")).toBeVisible();
  expect(await typed(page).inputValue()).toBe(before);
});
