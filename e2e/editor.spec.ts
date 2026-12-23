// What the editor can do beyond typing: blocks, tables, versions, slides, folders, pictures.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { after, barriers, crowded, drawer, edges, openEditor, printed, select, take, typed } from "./desk";
import { png } from "./samples";
import { overflow, settle, shoot, sizes, watch } from "./site";

test.use({ viewport: sizes.desktop });

test("offers blocks after a slash, and steers a table with Tab", async ({ page }) => {
  const problems = watch(page);
  const text = await openEditor(page);
  await text.fill("# Cake sale\n\n");
  await page.keyboard.press("Control+End");
  await page.keyboard.type("/");
  const list = page.getByRole("listbox", { name: "Insert" });
  await expect(list.getByRole("option")).toHaveCount(17);
  await page.waitForTimeout(150);
  await shoot(page, "markdownpad-slash");
  expect(await barriers(page)).toEqual([]);
  await page.keyboard.type("tab");
  await expect(list.getByRole("option").first()).toHaveText(/Table/);
  await page.keyboard.press("Enter");
  await expect(list).toBeHidden();
  await expect(text).toBeFocused();

  for (const word of ["Cake", "Baker", "Slices"]) {
    await page.keyboard.type(word);
    await page.keyboard.press("Tab");
  }
  for (const word of ["Lemon", "The hash", "12"]) {
    await page.keyboard.type(word);
    await page.keyboard.press("Tab");
  }
  const table = printed(page).locator("table");
  await expect(table.locator("th")).toHaveText(["Cake", "Baker", "Slices"]);
  await expect(table.locator("tbody tr").first().locator("td")).toHaveText(["Lemon", "The hash", "12"]);

  const tools = page.getByRole("group", { name: "Table" });
  await tools.getByRole("button", { name: "Add a column" }).click();
  await expect(table.locator("tr").first().locator("th")).toHaveCount(4);
  await tools.getByRole("button", { name: "Align right" }).click();
  await expect(tools.getByRole("button", { name: "Align right" })).toHaveAttribute("aria-pressed", "true");
  // The row that Tab has added is a row on the page too, although it is still empty.
  const heights = await table.locator("tbody tr").evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height));
  expect(heights).toHaveLength(2);
  expect(Math.abs(heights[0] - heights[1])).toBeLessThan(3);
  await shoot(page, "markdownpad-table");
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect(table.locator("tr").first().locator("th")).toHaveCount(3);

  // Escape sends the list away, and the slash stays a slash.
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  await expect(text).toHaveValue(/\/$/);
  expect(problems).toEqual([]);
});

test("finds and replaces, in one step to undo", async ({ page }) => {
  const problems = watch(page);
  const text = await openEditor(page);
  await text.fill("The dash, the DASH, and the dashboard.\n\nA dash of salt.\n");
  await page.keyboard.press("Control+h");
  const field = page.getByRole("textbox", { name: "Find", exact: true });
  await field.fill("dash");
  await expect(page.locator(".find-count")).toHaveText(/ of 4$/);
  await page.getByRole("button", { name: "Match case" }).click();
  await expect(page.locator(".find-count")).toHaveText(/ of 3$/);
  await page.getByRole("button", { name: "Whole word" }).click();
  await expect(page.locator(".find-count")).toHaveText(/ of 2$/);
  await page.getByRole("textbox", { name: "Replace with" }).fill("comma");
  await shoot(page, "markdownpad-find");
  expect(await barriers(page)).toEqual([]);
  await page.getByRole("button", { name: "Replace all" }).click();
  await expect(text).toHaveValue("The comma, the DASH, and the dashboard.\n\nA comma of salt.\n");
  await expect(page.getByText("Replaced 2 matches")).toBeVisible();
  await page.getByRole("button", { name: "Regular expression" }).click();
  await field.fill("(");
  await expect(page.locator(".find-count")).toHaveText("Invalid pattern");
  await expect(page.getByText("Check that all brackets and parentheses are paired.")).toBeVisible();
  await field.press("Escape");
  await page.keyboard.press("Control+z");
  await expect(text).toHaveValue("The dash, the DASH, and the dashboard.\n\nA dash of salt.\n");
  await page.keyboard.press("Control+y");
  await expect(text).toHaveValue("The comma, the DASH, and the dashboard.\n\nA comma of salt.\n");
  await page.keyboard.press("Control+z");
  await expect(text).toHaveValue(/^The dash/);
  expect(problems).toEqual([]);
});

test("keeps versions, compares them word by word and goes back", async ({ page }) => {
  const problems = watch(page);
  const text = await openEditor(page);
  await text.fill("# The rules\n\nMeetings end at noon. Everybody brings a pencil.\n\nCake is served afterwards.\n");
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Version kept")).toBeVisible();
  await select(text, "noon");
  await page.keyboard.type("the first yawn");
  await select(text, " Everybody brings a pencil.");
  await page.keyboard.press("Delete");
  await after(text, "afterwards");
  await page.keyboard.type(", and before");

  const list = await drawer(page, "Versions");
  const row = list.getByRole("listitem").filter({ hasText: "Kept by hand" }).first();
  await row.getByRole("button").first().click();
  const compare = page.locator(".compare");
  await expect(compare.locator(".compare-text ins").first()).toHaveText("the first yawn");
  await expect(compare.locator(".compare-text del").first()).toContainText("noon");
  await page.waitForTimeout(200);
  await shoot(page, "markdownpad-compare");
  expect(await barriers(page)).toEqual([]);

  await compare.getByRole("button", { name: "Name this version" }).click();
  const ask = page.getByRole("dialog", { name: "Name this version" });
  await ask.getByRole("textbox").fill("Before the revolution");
  await shoot(page, "markdownpad-ask");
  await page.keyboard.press("Enter");
  await expect(list.getByText("Before the revolution")).toBeVisible();
  // Escape leads back to the text, ready to go on writing.
  await page.keyboard.press("Escape");
  await expect(compare).toBeHidden();
  await expect(text).toBeFocused();

  await list.getByRole("button", { name: /^Before the revolution/ }).click();
  await compare.getByRole("button", { name: "Restore this version" }).click();
  await expect(compare).toBeHidden();
  await expect(text).toHaveValue(/Meetings end at noon\. Everybody brings a pencil\./);
  // The way back leads into this document, even when another one has been opened in the meantime.
  await drawer(page, "Documents");
  await list.getByRole("button", { name: "New document" }).click();
  await page.getByRole("menuitem", { name: "Empty document" }).click();
  await expect(text).toHaveValue("");
  const back = page.locator(".k-toasts").getByRole("button", { name: "Undo" });
  await back.click();
  await expect(page.getByLabel("Document title")).toHaveValue("The rules");
  await expect(text).toHaveValue(/Meetings end at the first yawn\./);
  // The text from before the way back is a version as well.
  await drawer(page, "Versions");
  await expect(list.getByText("Before a change").first()).toBeVisible();
  // Once someone goes on writing, the way back is no longer on offer: it would take that along.
  await list.getByRole("button", { name: "Actions for Before the revolution" }).click();
  await page.getByRole("menuitem", { name: "Restore this version" }).click();
  await expect(back).toBeVisible();
  await after(text, "Meetings end at noon");
  await page.keyboard.type(" sharp");
  await expect(back).toHaveCount(0);
  await expect(text).toHaveValue(/Meetings end at noon sharp\./);
  await page.reload();
  await expect(page.locator("#drawer").getByText("Before the revolution")).toBeVisible();
  expect(problems).toEqual([]);
});

test("shows the document as slides, over the whole screen", async ({ page }) => {
  const problems = watch(page);
  const text = await openEditor(page);
  await page.keyboard.press("Alt+5");
  const deck = page.getByRole("region", { name: "Slides" });
  await expect(deck.locator(".slide")).toHaveCount(5);
  await expect(deck.locator(".md-mermaid svg")).toBeVisible({ timeout: 30_000 });
  await deck.getByRole("button", { name: "Slide 2: Who does what" }).click();
  await expect(deck.locator(".slide[data-now]")).toContainText("Who does what");
  await expect(page.getByText("Slide 2 of 5")).toBeVisible();
  await page.waitForTimeout(300);
  await shoot(page, "markdownpad-slides");
  expect(await barriers(page)).toEqual([]);

  await page.getByRole("button", { name: "Show full screen" }).click();
  const show = page.getByRole("dialog", { name: "Slides" });
  await expect(show.getByRole("status")).toHaveText("Slide 2 of 5");
  await page.waitForTimeout(500);
  await shoot(page, "markdownpad-show");
  await page.keyboard.press("ArrowRight");
  await expect(show.getByRole("status")).toHaveText("Slide 3 of 5");
  await page.keyboard.press("End");
  await expect(show.getByRole("status")).toHaveText("Slide 5 of 5");
  await page.keyboard.press("Home");
  await expect(show.getByRole("status")).toHaveText("Slide 1 of 5");
  await page.waitForTimeout(500);
  await shoot(page, "markdownpad-show-first");
  await show.getByRole("button", { name: "Leave the slides" }).click();
  await expect(show).toBeHidden();

  // A text without three dashes is one slide, and can be cut at its headings.
  await text.fill("# Bread\n\nFlour and time.\n\n## Flour\n\nMuch.\n\n## Time\n\nMore.\n");
  await expect(deck.locator(".slide")).toHaveCount(1);
  await page.waitForTimeout(200);
  await shoot(page, "markdownpad-one-slide");
  await deck.getByRole("button", { name: "Start a new slide at each heading" }).click();
  await expect(deck.locator(".slide")).toHaveCount(3);
  await expect(text).toHaveValue(/time\.\n\n---\n\n## Flour/);
  expect(problems).toEqual([]);
});

test("starts from templates, sorts into folders, and brings back what was deleted", async ({ page }) => {
  const problems = watch(page);
  const text = await openEditor(page);
  await text.fill("");
  await expect(page.getByRole("button", { name: "Letter" })).toBeVisible();
  await page.waitForTimeout(200);
  await shoot(page, "markdownpad-empty");
  await page.getByRole("button", { name: "Letter" }).click();
  await expect(page.getByLabel("Document title")).toHaveValue("Your trumpet, seven in the morning");

  const list = await drawer(page, "Documents");
  for (const name of ["Minutes", "Recipe", "Readme"]) {
    await list.getByRole("button", { name: "New document" }).click();
    await page.getByRole("menuitem", { name, exact: true }).click();
  }
  await expect(list.locator(".doc")).toHaveCount(4);
  await list.getByRole("button", { name: "Actions for Pancakes for two" }).click();
  await page.getByRole("menuitem", { name: "Move to a folder" }).click();
  await page.getByRole("dialog", { name: "Move to a folder" }).getByRole("textbox").fill("Kitchen");
  await page.keyboard.press("Enter");
  await expect(list.getByRole("button", { name: /^Kitchen/ })).toBeVisible();
  await page.waitForTimeout(200);
  await shoot(page, "markdownpad-documents");
  expect(await barriers(page)).toEqual([]);

  await list.getByRole("textbox", { name: "Search all documents" }).fill("lumps");
  await expect(list.locator(".doc")).toHaveCount(1);
  await shoot(page, "markdownpad-search");
  await list.locator(".doc-open").click();
  await expect(page.locator(".find-count")).toHaveText("1 of 1");
  await list.getByRole("button", { name: "Clear search" }).click();

  await list.getByRole("button", { name: "Actions for Pancakes for two" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(list.getByText("Pancakes for two")).toHaveCount(0);
  await page.getByText("Deleted “Pancakes for two”").waitFor();
  await page.locator(".k-toasts").getByRole("button", { name: "Undo" }).click();
  await expect(list.getByRole("button", { name: /^Pancakes for two/ })).toBeVisible();

  await (await drawer(page, "Outline")).getByRole("button", { name: "How it is done" }).click();
  await expect(page.locator(".outline [aria-current]")).toHaveText(/How it is done/);
  expect(problems).toEqual([]);
});

test("takes pictures, files and text from other programs", async ({ page }) => {
  const problems = watch(page);
  const text = await openEditor(page);
  await text.fill("# Album\n\n");
  await page.keyboard.press("Control+End");
  const files = page.locator('input[type="file"]').first();
  await files.setInputFiles(png(480, 220, undefined, "Morning walk.png"));
  await expect(page.getByText("Image embedded")).toBeVisible();
  await expect(text).toHaveValue(/!\[Morning walk\]\(attachment:[a-z0-9-]+\)$/);
  const picture = printed(page).locator("img");
  await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(480);

  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await text.evaluate((area) => {
    const data = new DataTransfer();
    data.setData("text/html", "<h2>From a web page</h2><ul><li>with <b>bold</b> words</li><li>and a <a href='https://example.org/'>link</a></li></ul>");
    data.setData("text/plain", "From a web page\nwith bold words\nand a link");
    area.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(text).toHaveValue(/## From a web page\n\n- with \*\*bold\*\* words\n- and a \[link\]\(https:\/\/example\.org\/\)/);
  await shoot(page, "markdownpad-picture");

  await files.setInputFiles([
    { name: "From elsewhere.md", mimeType: "text/markdown", buffer: Buffer.from("\uFEFF# Hello\r\n\r\nFrom a file.\r\n") },
    { name: "notes.html", mimeType: "text/html", buffer: Buffer.from("<h1>Notes</h1><p>Written <em>elsewhere</em>.</p>") },
  ]);
  await expect(page.getByText("2 files opened")).toBeVisible();
  await expect(page.getByLabel("Document title")).toHaveValue("notes");
  await expect(typed(page)).toHaveValue(/^# Notes\n\nWritten \*elsewhere\*\.\n$/);
  const list = await drawer(page, "Documents");
  await list.getByRole("button", { name: /^From elsewhere/ }).click();
  await expect(typed(page)).toHaveValue("# Hello\n\nFrom a file.\n");

  // One from an old Windows program, with its own numbers for letters, and an archive with the wrong name.
  await files.setInputFiles([
    { name: "Letter from 1998.txt", mimeType: "text/plain", buffer: Buffer.from([0x93, 0x47, 0x72, 0xfc, 0xdf, 0x65, 0x94]) },
    { name: "Holiday.txt", mimeType: "text/plain", buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]) },
  ]);
  await expect(page.getByText("Holiday.txt is not a text file")).toBeVisible();
  await expect(page.getByLabel("Document title")).toHaveValue("Letter from 1998");
  await expect(typed(page)).toHaveValue("“Grüße”");
  expect(problems).toEqual([]);
});

test("dims the rest, keeps the line in the middle, and changes the page", async ({ page }) => {
  const problems = watch(page);
  const text = await openEditor(page);
  await page.getByRole("button", { name: "Dim everything but the paragraph" }).click();
  await page.getByRole("button", { name: "Keep the line I write in the middle" }).click();
  await select(text, "The semicolon sent its apologies");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(400);
  const middle = await page.evaluate(() => {
    const lit = document.querySelector(".editor-mirror .lit")?.getBoundingClientRect();
    const frame = document.querySelector(".typed-frame")?.getBoundingClientRect();
    return lit && frame ? (lit.top - frame.top) / frame.height : -1;
  });
  expect(middle).toBeGreaterThan(0.3);
  expect(middle).toBeLessThan(0.55);
  await shoot(page, "markdownpad-focus");

  await page.getByRole("button", { name: "Settings" }).click();
  await page.waitForTimeout(150);
  expect(await edges(page)).toHaveLength(1);
  await shoot(page, "markdownpad-settings");
  await page.getByRole("switch", { name: "Dim everything but the paragraph" }).click();
  await page.waitForTimeout(250);
  // Dimmed lines are faint on purpose, so everything is looked at once they are lit again.
  expect(await barriers(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Page style" }).click();
  await page.getByRole("menuitemradio", { name: /GitHub/ }).click();
  await expect(printed(page).locator(".md-body")).toHaveClass(/md-theme-github/);
  await page.waitForTimeout(200);
  await shoot(page, "markdownpad-github");
  expect(problems).toEqual([]);
});

test("counts and prints while someone goes on typing", async ({ page }) => {
  const problems = watch(page);
  const text = await openEditor(page);
  await text.fill("one ");
  const count = page.locator(".status-count");
  await expect(count).toContainText("1 word");
  await page.keyboard.press("Control+End");
  let typing = true;
  const done = page.keyboard.type("two three four five six seven eight nine ten eleven twelve", { delay: 60 }).then(() => {
    typing = false;
  });
  await expect(count).toContainText(/\b[3-9] words/);
  await expect(printed(page)).toContainText("two three");
  expect(typing).toBe(true);
  await done;
  await expect(count).toContainText("12 words");
  expect(problems).toEqual([]);
});

test("a page brought up to date bit by bit is the same as one made at once", async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  const text = await openEditor(page);
  const body = printed(page).locator(".md-body");
  const shown = () =>
    body.evaluate((root) => {
      const copy = root.cloneNode(true) as HTMLElement;
      const boxes = [...root.querySelectorAll("input")];
      copy.querySelectorAll("input").forEach((box, index) => box.setAttribute("data-ticked", String(boxes[index].checked)));
      // Depends on the width of the window, not on the text.
      for (const block of copy.querySelectorAll("[tabindex]")) block.removeAttribute("tabindex");
      return copy.innerHTML;
    });
  const bits = ["# Title\n\n", "## Part\n\n", "- one\n- two\n", "- [ ] open\n- [x] done\n\n", "1. first\n2. second\n\n", "> quoted\n\n", "| a | b |\n| --- | --- |\n| 1 | 2 |\n\n", "```js\nconst a = 1;\n```\n\n", "$$\na^2\n$$\n\n", "A $b$ and **c**[^1].\n\n", "[^1]: A note.\n\n", "---\n\n", "<details>\n<summary>More</summary>\n\nInside\n\n</details>\n\n", "Plain words.\n\n", "\n", "```\n", "$$\n", "> ", "- "];
  // Always the same accidents, so that a failure can be repeated.
  let seed = 22;
  const roll = (sides: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % sides;
  };
  for (let round = 0; round < 6; round++) {
    let source = "";
    for (let step = 0; step < 16; step++) {
      const lines = source.split("\n");
      const at = roll(lines.length);
      const gone = roll(4) === 0 ? 1 + roll(3) : 0;
      const come = gone > 0 ? "" : bits[roll(bits.length)];
      source = [...lines.slice(0, at), come + lines.slice(at + gone).join("\n")].join("\n");
      await text.fill(source);
      await page.waitForTimeout(90);
    }
    // The slowest page waits half a second before it is set.
    await page.waitForTimeout(900);
    const bitByBit = await shown();
    await page.reload();
    await expect(typed(page)).toHaveValue(source);
    await expect.poll(shown, source).toBe(bitByBit);
  }
  expect(problems).toEqual([]);
});

test("saves while someone types without a pause", async ({ page }) => {
  const problems = watch(page);
  const text = await openEditor(page);
  await text.fill("# Breathless\n\n");
  await page.waitForTimeout(600);
  await page.keyboard.press("Control+End");
  let typing = true;
  const done = page.keyboard.type("no full stop and no comma ".repeat(3), { delay: 110 }).then(() => {
    typing = false;
  });
  const saved = () =>
    page.evaluate(
      () =>
        new Promise<string>((resolve, reject) => {
          const opening = indexedDB.open("markdownpad");
          opening.onerror = () => reject(opening.error);
          opening.onsuccess = () => {
            const reading = opening.result.transaction("docs").objectStore("docs").getAll();
            reading.onsuccess = () => {
              opening.result.close();
              resolve(reading.result.map(({ content }: { content: string }) => content).join("\n"));
            };
          };
        }),
    );
  await expect.poll(saved).toContain("# Breathless\n\nno full stop");
  expect(typing).toBe(true);
  await done;
  await expect(text).toHaveValue(`# Breathless\n\n${"no full stop and no comma ".repeat(3)}`);
  expect(problems).toEqual([]);
});

test("lists its keys without moving anything", async ({ page }) => {
  const problems = watch(page);
  await openEditor(page);
  const desk = page.locator(".desk");
  const before = await desk.boundingBox();
  await page.getByRole("button", { name: "Help" }).click();
  await page.getByRole("menuitem", { name: "Keyboard shortcuts" }).click();
  const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(sheet).toBeVisible();
  expect(await desk.boundingBox()).toEqual(before);
  const rows = sheet.locator("dl > div").filter({ visible: true });
  const names = await rows.locator("dt").allTextContents();
  expect(names.length).toBeGreaterThan(25);
  expect(names.filter((name) => !name.trim())).toEqual([]);
  const palette = rows.filter({ hasText: "Search or run a command" });
  await expect(palette).toHaveCount(1);
  await expect(palette.locator("kbd")).toHaveText([/Ctrl/, /Shift/, "P"]);
  await page.waitForTimeout(300);
  await shoot(page, "markdownpad-keys");
  expect(problems).toEqual([]);
});

test("has everything in the dark, in German and from right to left", async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await openEditor(page);
  await drawer(page, "Outline");
  await expect(page.locator(".toolbar").getByRole("button", { name: "Undo" })).toBeVisible();
  await shoot(page, "markdownpad-dark-outline");
  expect(await barriers(page)).toEqual([]);
  await page.keyboard.press("Alt+5");
  await expect(page.locator(".deck-list .slide")).toHaveCount(5);
  await page.waitForTimeout(500);
  await shoot(page, "markdownpad-dark-slides");
  expect(await barriers(page)).toEqual([]);
  await page.emulateMedia({ colorScheme: "light" });
  await page.keyboard.press("Alt+2");
  for (const language of ["de", "ar"]) {
    await page.goto(`/editor/?lang=${language}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted, language);
    await expect(page.locator(".desk[data-ready]")).toBeVisible();
    await settle(page, 900);
    await shoot(page, `markdownpad-${language}`);
  }
  // Slides follow the direction of the text, whatever the language of the controls.
  await page.locator("textarea[data-document]").fill("# شريحة أولى\n\nنص من اليمين إلى اليسار.\n\n---\n\n## الثانية\n\n- بند\n- بند آخر\n");
  await page.keyboard.press("Alt+5");
  await expect(page.locator(".deck-list .md-body").nth(1)).toHaveCSS("direction", "rtl");
  await expect(page.locator(".outline button")).toHaveCount(2);
  await page.waitForTimeout(400);
  // The lists begin at the outer side, as far from the edge as in English.
  expect(await page.locator("#drawer").evaluate((list) => list.getBoundingClientRect().right - (list.querySelector("[role=tab]")?.getBoundingClientRect().right ?? 0))).toBeCloseTo(18, 0);
  await shoot(page, "markdownpad-ar-slides");
  // Full screen, a tap turns the page on. Only near the side where reading starts does it turn back.
  await page.locator(".deck-side .running-head .btn").click();
  const slide = page.locator("dialog.show [data-part=now]");
  await expect(slide).toContainText("الثانية");
  await page.waitForTimeout(400);
  await page.mouse.click(1380, 450);
  await expect(slide).toContainText("شريحة أولى");
  await page.mouse.click(700, 450);
  await expect(slide).toContainText("الثانية");
  await page.keyboard.press("ArrowRight");
  await expect(slide).toContainText("شريحة أولى");
  expect(problems).toEqual([]);
});

test("has room for its controls in every window, in long words too", async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  for (const [width, height] of [[1280, 720], [1100, 800], [1024, 768], [768, 1024], [360, 640]]) {
    await page.setViewportSize({ width, height });
    for (const language of ["de", "en"]) {
      await page.goto(`/editor/?lang=${language}`);
      await page.waitForFunction((wanted) => document.documentElement.lang === wanted, language);
      await expect(page.locator(".desk[data-ready]")).toBeVisible();
      await settle(page, 700);
      expect(await crowded(page), `${language} at ${width}`).toEqual([]);
      expect(await overflow(page)).toEqual([]);
      await shoot(page, `markdownpad-${width}-${language}`);
    }
    if (width < 760) continue;
    await drawer(page, "Versions");
    await page.waitForTimeout(250);
    expect(await crowded(page), `with the drawer at ${width}`).toEqual([]);
    await shoot(page, `markdownpad-${width}-drawer`);
    if (width >= 1100) await page.getByRole("button", { name: "Documents", exact: true }).click();
  }
  expect(problems).toEqual([]);
});

test("keeps two tabs with the same document in step", async ({ page, context }) => {
  const problems = watch(page);
  const here = await openEditor(page);
  const other = await context.newPage();
  await other.setViewportSize(sizes.desktop);
  const loud = watch(other);
  const there = await openEditor(other);
  await here.fill("# Two windows\n\nOne text.\n");
  await expect(there).toHaveValue("# Two windows\n\nOne text.\n");
  await expect(printed(other).getByRole("heading", { level: 1 })).toHaveText("Two windows");

  // Written in both before either was saved: the last one stays, and the other is a version.
  await here.fill("# Two windows\n\nWritten here.\n");
  await there.fill("# Two windows\n\nWritten there.\n");
  await expect(other.getByText("This document was changed in another tab, too")).toBeVisible();
  await expect(here).toHaveValue(/Written there/);
  await other.getByRole("button", { name: "Show versions" }).click();
  await other.locator("#drawer").getByRole("listitem").filter({ hasText: "Written in another tab" }).getByRole("button").first().click();
  await expect(other.locator(".compare-text del")).toHaveText("here");
  await expect(other.locator(".compare-text ins")).toHaveText("there");
  expect(loud).toEqual([]);
  expect(problems).toEqual([]);
});

test("works where the browser keeps nothing, and says so", async ({ page, context }) => {
  const problems = watch(page);
  // A database that opens, but gives nothing back.
  const broken = await context.newPage();
  await broken.addInitScript(() => {
    IDBObjectStore.prototype.getAll = () => {
      throw new DOMException("Internal error", "UnknownError");
    };
  });
  await openEditor(broken);
  await expect(broken.getByText("Not saved: storage is blocked")).toBeVisible();
  await expect(typed(broken)).toHaveValue(/^# Minutes of the punctuation committee/);
  await broken.close();
  // None at all.
  await page.addInitScript(() => Object.defineProperty(window, "indexedDB", { get: () => undefined }));
  const text = await openEditor(page);
  await expect(page.getByText("Not saved: storage is blocked")).toBeVisible();
  await text.fill("# Passing through\n");
  await expect(printed(page).getByRole("heading", { level: 1 })).toHaveText("Passing through");
  const [file] = await Promise.all([page.waitForEvent("download"), take(page, /Markdown file/)]);
  expect(readFileSync(await file.path(), "utf8")).toBe("# Passing through\n");
  await shoot(page, "markdownpad-blocked");
  // A text that is kept nowhere does not go without a question.
  const questions: string[] = [];
  page.on("dialog", (dialog) => {
    questions.push(dialog.type());
    void dialog.accept();
  });
  await page.reload();
  // The last words have been noted in the other place where a page may keep something.
  await expect(typed(page)).toHaveValue("# Passing through\n");
  expect(questions).toEqual(["beforeunload"]);
  expect(problems).toEqual([]);

  // Not even there.
  const bare = await context.newPage();
  await bare.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", { get: () => undefined });
    const denied = () => {
      throw new DOMException("Access is denied for this document.", "SecurityError");
    };
    Object.defineProperty(window, "localStorage", { get: denied });
  });
  const lost = await openEditor(bare);
  await lost.click();
  await lost.fill("# Nowhere\n");
  await expect(printed(bare).getByRole("heading", { level: 1 })).toHaveText("Nowhere");
  const asked: string[] = [];
  bare.on("dialog", (dialog) => {
    asked.push(dialog.type());
    void dialog.accept();
  });
  await bare.reload();
  await expect(typed(bare)).toHaveValue(/^# Minutes of the punctuation committee/);
  expect(asked).toEqual(["beforeunload"]);
});

test("keeps the last word of someone who leaves in the middle of it", async ({ page }) => {
  const problems = watch(page);
  const text = await openEditor(page);
  // The page goes at the moment the text changes, long before the pause after which it is saved.
  const leave = text.evaluate((area: HTMLTextAreaElement) => {
    area.value = "# Gone in a hurry\n";
    area.dispatchEvent(new Event("input", { bubbles: true }));
    location.reload();
  });
  await Promise.all([page.waitForEvent("load"), leave.catch(() => undefined)]);
  await expect(typed(page)).toHaveValue("# Gone in a hurry\n");
  expect(problems).toEqual([]);
});

test.describe("without a connection", () => {
  test.use({ serviceWorkers: "allow" });
  test("writes, sets formulas and exports as before", async ({ page, context }) => {
    test.setTimeout(120_000);
    await openEditor(page);
    await page.waitForFunction(() => document.documentElement.dataset.offline === "ready", undefined, { timeout: 60_000 });
    // The typefaces come last, those of formulas that nobody has written yet included.
    const formulas = () =>
      page.evaluate(async () => {
        const kept = await Promise.all((await caches.keys()).map(async (name) => (await caches.open(name)).keys()));
        return kept.flat().filter(({ url }) => /KaTeX_[^/]*\.woff2$/.test(url)).length;
      });
    await expect.poll(formulas, { timeout: 20_000 }).toBeGreaterThanOrEqual(20);
    await context.setOffline(true);
    await page.reload();
    const problems = watch(page);
    const text = await openEditor(page);
    await text.fill("# Far from any mast\n\nA $\\mathfrak{g}$, a **bold** and a *slanted* word.\n\n```js\nconst signal = null;\n```\n\n```mermaid\nflowchart LR\n  A[No signal] --> B[No problem]\n```\n");
    const paper = printed(page);
    await expect(paper.locator(".katex-html .mathfrak")).toBeVisible();
    await expect(paper.locator(".hljs-keyword")).toHaveText("const");
    await expect(paper.locator(".md-mermaid svg")).toContainText(/No\s*problem/);
    await expect.poll(() => page.evaluate(() => [...document.fonts].some(({ family, status }) => family.includes("KaTeX_Fraktur") && status === "loaded"))).toBe(true);
    const [file] = await Promise.all([page.waitForEvent("download"), take(page, /Web page/)]);
    const web = readFileSync(await file.path(), "utf8");
    for (const face of ['"Literata";font-style:normal', '"Literata";font-style:italic', '"Courier Prime"', '"KaTeX_Fraktur"']) expect(web).toContain(`@font-face{font-family:${face}`);
    await page.reload();
    await expect(typed(page)).toHaveValue(/^# Far from any mast/);
    expect(problems.filter((problem) => problem.startsWith("error:"))).toEqual([]);
  });
});

test("stays quick in a document as long as a book", async ({ page }) => {
  test.setTimeout(120_000);
  const text = await openEditor(page);
  const chapter = (number: number) => `## Chapter ${number}\n\n${"The comma asked for a pause, and **got one**. ".repeat(12)}\n\n- one\n- two\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n`;
  const book = `# A long one\n\n${Array.from({ length: 400 }, (_, index) => chapter(index + 1)).join("")}`;
  // It comes as a file, because the browser takes half a minute to put in as many lines the way a test types them.
  await page.locator('input[type="file"]').first().setInputFiles({ name: "Book.md", mimeType: "text/markdown", buffer: Buffer.from(book) });
  await expect(page.getByLabel("Document title")).toHaveValue("Book");
  await expect(printed(page).locator("h2")).toHaveCount(400, { timeout: 30_000 });
  await text.focus();
  await page.keyboard.press("Control+End");
  await page.evaluate(() => {
    const kept = window as Window & { waits?: number[] };
    kept.waits = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (entry.name === "input") kept.waits?.push(entry.duration);
    }).observe({ type: "event", durationThreshold: 16 } as PerformanceObserverInit);
  });
  const words = "and nobody minded the wait at all";
  await page.keyboard.type(words, { delay: 90 });
  await expect(printed(page).locator("p").last()).toHaveText(words);
  const waits = (await page.evaluate(() => (window as Window & { waits?: number[] }).waits ?? [])).sort((a, b) => a - b);
  const middle = waits.at(waits.length >> 1) ?? 0;
  const longest = waits.at(-1) ?? 0;
  mkdirSync("e2e/.shots", { recursive: true });
  writeFileSync("e2e/.shots/markdownpad-speed.txt", `${book.length} characters, ${words.length} keys, ${waits.length} of them slower than 16 ms\nmiddle ${middle} ms, longest ${longest} ms\n`);
  expect(middle).toBeLessThan(250);
  expect(longest).toBeLessThan(2000);
});

test("packs every document into one file, and opens it again where nothing is left", async ({ page }) => {
  const problems = watch(page);
  const text = await openEditor(page);
  const files = page.locator('input[type="file"]').first();
  await text.fill("# Album\n\n");
  await page.keyboard.press("Control+End");
  await files.setInputFiles(png(480, 220, undefined, "Morning walk.png"));
  await expect(text).toHaveValue(/attachment:[a-z0-9-]+\)$/);
  const album = await text.inputValue();
  const list = await drawer(page, "Documents");
  for (const count of [2, 3, 4]) {
    await list.getByRole("button", { name: "New document" }).click();
    await page.getByRole("menuitem", { name: "Recipe", exact: true }).click();
    await expect(list.locator(".doc")).toHaveCount(count);
  }
  await list.getByRole("button", { name: "Actions for Pancakes for two" }).first().click();
  await page.getByRole("menuitem", { name: "Move to a folder" }).click();
  await page.getByRole("dialog", { name: "Move to a folder" }).getByRole("textbox").fill("Kitchen/Sunday");
  await page.keyboard.press("Enter");
  await expect(list.getByRole("button", { name: /^Kitchen\/Sunday/ })).toBeVisible();

  const [file] = await Promise.all([page.waitForEvent("download"), list.getByRole("button", { name: /^Download all documents/ }).click()]);
  expect(file.suggestedFilename()).toMatch(/^MarkdownPad \d{4}-\d\d-\d\d\.zip$/);
  // Another program finds nothing wrong with it.
  const kept = await file.path();
  execFileSync("unzip", ["-tq", kept]);
  expect(execFileSync("unzip", ["-Z1", kept], { encoding: "utf8" }).trim().split("\n").sort()).toEqual(["Album.md", "Kitchen/Sunday/Pancakes for two.md", "Pancakes for two 2.md", "Pancakes for two.md"]);
  const archive = { name: file.suggestedFilename(), mimeType: "application/zip", buffer: readFileSync(kept) };

  // Where everything still is, nothing is made twice.
  await files.setInputFiles(archive);
  await expect(page.getByText("4 documents were here already")).toBeVisible();
  await expect(list.locator(".doc")).toHaveCount(4);

  await page.goto("/privacy/");
  await settle(page);
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await page.getByRole("dialog", { name: "Clear all saved work?" }).getByRole("button", { name: "Clear saved work" }).click();
  await expect(page.getByText("All saved work is gone from this browser.")).toBeVisible();
  await openEditor(page);
  await drawer(page, "Documents");
  await expect(list.locator(".doc")).toHaveCount(1);
  await files.setInputFiles(archive);
  await expect(page.getByText("4 files opened")).toBeVisible();
  await expect(list.locator(".doc")).toHaveCount(5);
  await expect(list.getByRole("button", { name: /^Kitchen\/Sunday/ })).toBeVisible();
  await list.getByRole("button", { name: /^Album/ }).click();
  await expect(typed(page)).toHaveValue(`${album}\n`);
  await expect(page.locator(".status-count")).toContainText("3 words");
  await expect.poll(() => printed(page).locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(480);
  await shoot(page, "markdownpad-archive");
  await page.locator(".k-toasts").getByRole("button", { name: "Undo" }).click();
  await expect(list.locator(".doc")).toHaveCount(1);
  await expect(typed(page)).toHaveValue(/^# Minutes of the punctuation committee/);
  expect(problems).toEqual([]);
});

test("clears everything it has kept, after asking", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/privacy/");
  await settle(page);
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await expect(page.getByText("Nothing is saved in this browser.")).toBeVisible();

  const text = await openEditor(page);
  await text.fill("# A secret\n\nNobody knows.\n");
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Version kept")).toBeVisible();
  await page.goto("/privacy/");
  await settle(page);
  await page.getByRole("button", { name: "Clear saved work" }).click();
  const ask = page.getByRole("dialog", { name: "Clear all saved work?" });
  await expect(ask).toContainText("1 document, its earlier versions and its pictures");
  await expect(ask.getByRole("heading")).toHaveCSS("color", "rgb(22, 36, 43)");
  await shoot(page, "markdownpad-clear");
  expect(await barriers(page)).toEqual([]);
  await ask.getByRole("button", { name: "Clear saved work" }).click();
  await expect(page.getByText("All saved work is gone from this browser.")).toBeVisible();
  await openEditor(page);
  await expect(typed(page)).toHaveValue(/^# Minutes of the punctuation committee/);
  expect(problems).toEqual([]);
});
