// The main journeys through the editor, in a real browser.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { after, barriers, drawer, edges, line, openEditor, printed, select, take, typed } from "./desk";
import { settle, shoot, sizes, watch } from "./site";

const TITLE = "Minutes of the punctuation committee";

test.describe("on a computer", () => {
  test.use({ viewport: sizes.desktop });

  test("opens with a document, and undoes and keeps what is written in it", async ({ page }) => {
    const problems = watch(page);
    const text = await openEditor(page);
    const paper = printed(page);
    await expect(page.getByLabel("Document title")).toHaveValue(TITLE);
    await expect(paper.getByRole("heading", { level: 1 })).toHaveText(TITLE);
    await expect(paper.locator("tbody tr")).toHaveCount(5);
    await expect(paper.locator(".md-mermaid svg")).toBeVisible({ timeout: 30_000 });

    // Above the page stands the chapter it is in, and nothing while the title itself is in sight.
    const running = page.locator(".page-side .running-title");
    await expect(running).toHaveText("");
    await paper.getByRole("heading", { name: "Who does what" }).evaluate((title) => {
      const frame = title.closest(".page-frame");
      if (frame) frame.scrollTop += title.getBoundingClientRect().bottom - frame.getBoundingClientRect().top + 8;
    });
    await expect(running).toHaveText("Who does what");
    await paper.evaluate((frame) => {
      frame.scrollTop = 0;
    });
    await expect(running).toHaveText("");

    const undo = page.getByRole("button", { name: "Undo" });
    await expect(undo).toBeDisabled();
    await text.focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("The comma asked for a pause.");
    await expect(paper.locator("p", { hasText: "The comma asked for a pause." })).toBeVisible();
    await page.keyboard.press("Control+z");
    await expect(paper).not.toContainText("asked for a pause");
    await expect(undo).toBeDisabled();
    await page.keyboard.press("Control+Shift+z");
    await expect(paper).toContainText("The comma asked for a pause.");

    // A step is a sentence, however often the page was set anew while it was typed. Another view keeps the steps.
    await page.keyboard.type(" It got one.", { delay: 60 });
    await expect(paper).toContainText("It got one.");
    await page.keyboard.press("Alt+3");
    await expect(text).toBeHidden();
    await page.keyboard.press("Alt+2");
    await expect(text).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(text).toHaveValue(/The comma asked for a pause\.$/);

    await select(text, "a pause");
    await page.keyboard.press("Control+b");
    await expect(paper.locator("strong", { hasText: "a pause" })).toBeVisible();
    await undo.click();
    await expect(paper.locator("strong", { hasText: "a pause" })).toHaveCount(0);
    await page.getByRole("button", { name: "Redo" }).click();
    await expect(paper.locator("strong", { hasText: "a pause" })).toBeVisible();

    // A box that is ticked on the page is ticked in the text.
    const box = paper.getByRole("checkbox").nth(1);
    await expect(box).not.toBeChecked();
    await box.click();
    await expect(paper.getByRole("checkbox").nth(1)).toBeChecked();
    await expect(text).toHaveValue(/- \[x\] Tick this box/);
    await page.keyboard.press("Control+z");
    await expect(paper.getByRole("checkbox").nth(1)).not.toBeChecked();
    // Undone before the page could follow, the box goes back as well.
    await paper.getByRole("checkbox").nth(1).evaluate((input: HTMLInputElement) => {
      input.click();
      document.querySelector<HTMLElement>(".toolbar .undo")?.click();
    });
    await expect(text).toHaveValue(/- \[ \] Tick this box/);
    await expect(paper.getByRole("checkbox").nth(1)).not.toBeChecked();

    await page.waitForTimeout(700);
    await page.reload();
    await expect(typed(page)).toHaveValue(/The comma asked for \*\*a pause\*\*\.$/);
    await expect(printed(page)).toContainText("The comma asked for a pause.");
    expect(problems).toEqual([]);
  });

  test("lets the document leave as Markdown, a web page and slides", async ({ page, context }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await openEditor(page);
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.waitForTimeout(150);
    await shoot(page, "markdownpad-export");
    expect(await barriers(page)).toEqual([]);
    await page.keyboard.press("Escape");

    const download = async (name: RegExp) => {
      const [file] = await Promise.all([page.waitForEvent("download"), take(page, name)]);
      return { name: file.suggestedFilename(), text: readFileSync(await file.path(), "utf8") };
    };
    const markdown = await download(/Markdown file/);
    expect(markdown.name).toBe(`${TITLE}.md`);
    expect(markdown.text).toContain("| Hash | announces headings | `#` |");
    expect(markdown.text).toMatch(/\[image-sample-committee\]: data:image\/svg\+xml;base64,/);

    const web = await download(/Web page/);
    expect(web.name).toBe(`${TITLE}.html`);
    for (const part of [`<title>${TITLE}</title>`, "<table", "<math", "<svg", "@font-face", "data:image/svg+xml;base64,"]) expect(web.text).toContain(part);
    expect(web.text).not.toMatch(/<script|https?:\/\/(?!www\.w3\.org)/);
    // The formula carries its own typefaces, and only those it uses.
    expect(web.text).toContain('@font-face{font-family:"KaTeX_Main"');
    expect(web.text).not.toContain('@font-face{font-family:"KaTeX_Fraktur"');

    const deck = await download(/Slides/);
    expect(deck.name).toBe(`${TITLE}.slides.html`);
    expect(deck.text.match(/<section class="md-stage"/g)).toHaveLength(5);

    mkdirSync("e2e/.shots", { recursive: true });
    const paper = await context.newPage();
    const loud = watch(paper);
    await paper.setContent(web.text);
    await settle(paper);
    await expect(paper.locator(".katex-html").first()).toBeVisible();
    expect(await paper.evaluate(() => [...document.fonts].filter(({ family, status }) => /KaTeX_Main/.test(family) && status === "loaded").length)).toBeGreaterThan(0);
    await shoot(paper, "markdownpad-exported-page", true);
    writeFileSync("e2e/.shots/markdownpad-exported.pdf", await paper.pdf({ preferCSSPageSize: true }));
    await paper.setContent(deck.text);
    await settle(paper);
    await expect(paper.locator(".md-stage.now")).toContainText(TITLE);
    await shoot(paper, "markdownpad-exported-slide-1");
    await paper.keyboard.press("ArrowRight");
    await expect(paper.locator(".md-stage.now table")).toBeVisible();
    await expect(paper.locator(".md-stage.now .footnotes")).toContainText("asked to join two meetings");
    await paper.waitForTimeout(250);
    await shoot(paper, "markdownpad-exported-slide-2");
    // On a link that has the focus, Enter belongs to the link and does not turn the slide.
    await paper.locator(".md-stage.now a").first().focus();
    await paper.keyboard.press("Enter");
    await paper.waitForTimeout(150);
    await expect(paper.locator(".md-stage.now table")).toBeVisible();
    await paper.keyboard.press("End");
    await expect(paper.locator(".md-stage.now")).toContainText("the full stop had the last word");
    // A link to a heading leads to the slide it is on, and a number to the slide with that number.
    await paper.evaluate(() => {
      location.hash = "who-does-what";
    });
    await expect(paper.locator(".md-stage.now h2")).toHaveText("Who does what");
    await paper.evaluate(() => {
      location.hash = "1";
    });
    await expect(paper.locator(".md-stage.now")).toContainText(TITLE);
    writeFileSync("e2e/.shots/markdownpad-exported-slides.pdf", await paper.pdf({ preferCSSPageSize: true }));
    expect(loud).toEqual([]);
    expect(problems).toEqual([]);
  });

  test("prints, and copies as rich text, HTML and Markdown", async ({ page }) => {
    // The dialog of the browser cannot be pressed by a test, so its place is taken.
    await page.addInitScript(() => {
      window.print = () => {
        (window.top as Window & { sheet?: string }).sheet = document.title;
        window.dispatchEvent(new Event("afterprint"));
      };
      // Safari takes a copy only while the click is being answered, however long it is in the making.
      const write = Clipboard.prototype.write;
      Clipboard.prototype.write = function (items) {
        const top = window as Window & { asked?: string[] };
        top.asked = [...(top.asked ?? []), window.event?.type ?? "too late"];
        return write.call(this, items);
      };
    });
    const problems = watch(page);
    await openEditor(page);
    await take(page, /PDF or print/);
    await expect.poll(() => page.evaluate(() => (window as Window & { sheet?: string }).sheet)).toBe(TITLE);

    await take(page, /HTML source/);
    await expect(page.getByText("HTML copied")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/<h1[^>]*>Minutes of the punctuation committee<\/h1>/);
    await take(page, /^Markdown$/);
    await expect(page.getByText("Markdown copied")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`# ${TITLE}\n`);
    await take(page, /Rich text/);
    await expect(page.getByText("Copied as rich text")).toBeVisible();
    const rich = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      return (await item.getType("text/html")).text();
    });
    expect(rich).toMatch(/<table[^>]*style="[^"]*border-collapse/);
    expect(await page.evaluate(() => (window as Window & { asked?: string[] }).asked)).toEqual(["click", "click"]);
    expect(problems).toEqual([]);
  });

  test("moves the line by mouse, and all the way to either side", async ({ page }) => {
    const problems = watch(page);
    await openEditor(page);
    const bar = line(page);
    await expect(bar).toHaveAttribute("aria-valuenow", "50");
    const pull = async (from: number, to: number) => {
      await page.mouse.move(from, 480);
      await page.mouse.down();
      await page.mouse.move((from + to) / 2, 480, { steps: 5 });
      await page.mouse.move(to, 480, { steps: 5 });
      await page.mouse.up();
    };
    await pull(720, 480);
    await expect(bar).toHaveAttribute("aria-valuenow", "33");
    await shoot(page, "markdownpad-line-third");
    await pull(480, 40);
    await expect(bar).toHaveAttribute("aria-valuenow", "0");
    await expect(page.getByRole("button", { name: "Read", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(typed(page)).toBeHidden();
    await shoot(page, "markdownpad-read");
    await pull(22, 720);
    await expect(bar).toHaveAttribute("aria-valuenow", "50");
    await expect(typed(page)).toBeVisible();
    await pull(720, 1425);
    await expect(page.getByRole("button", { name: "Write", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(printed(page)).toHaveCount(0);
    await page.waitForTimeout(200);
    await shoot(page, "markdownpad-write");
    await bar.dblclick();
    await expect(bar).toHaveAttribute("aria-valuenow", "50");
    expect(problems).toEqual([]);
  });

  test("works from the keyboard alone", async ({ page }) => {
    const problems = watch(page);
    const text = await openEditor(page);
    // Tab gets there from the top of the page, and past the text.
    const reach = async (wanted: () => Promise<boolean>, most = 40) => {
      for (let press = 0; press < most; press += 1) {
        await page.keyboard.press("Tab");
        if (await wanted()) return;
      }
      throw new Error("not reached with Tab");
    };
    const focused = (selector: string) => () => page.evaluate((wanted) => document.activeElement?.matches(wanted) ?? false, selector);
    await reach(focused("textarea"));
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.type("- Written without a mouse");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.type("from the first key to the last");
    await expect(text).toHaveValue(/\n- Written without a mouse\n {2}- from the first key to the last$/);
    await page.keyboard.press("Escape");
    await reach(focused(".cutline"), 12);

    const bar = line(page);
    await page.keyboard.press("ArrowRight");
    await expect(bar).toHaveAttribute("aria-valuenow", "52");
    await page.keyboard.press("Shift+ArrowLeft");
    await expect(bar).toHaveAttribute("aria-valuenow", "42");
    await page.keyboard.press("Home");
    await expect(bar).toHaveAttribute("aria-valuenow", "50");

    await page.keyboard.press("Alt+3");
    await expect(text).toBeHidden();
    await page.keyboard.press("Alt+1");
    await expect(text).toBeFocused();
    await expect(printed(page)).toHaveCount(0);
    await page.keyboard.press("Alt+4");
    await expect(page.locator(".desk-bar")).toHaveCount(0);
    await page.waitForTimeout(200);
    await shoot(page, "markdownpad-quiet");
    await page.keyboard.press("Escape");
    await expect(page.locator(".desk-bar")).toBeVisible();
    await page.keyboard.press("Alt+2");
    await expect(printed(page)).toBeVisible();

    await page.keyboard.press("Control+f");
    await expect(page.getByRole("textbox", { name: "Find", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(text).toBeFocused();
    expect(problems).toEqual([]);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: sizes.phone, hasTouch: true, isMobile: true });

  const go = (page: Page, name: string) => page.getByRole("navigation", { name: "View" }).getByRole("button", { name, exact: true }).tap();

  test("writes, reads, shows slides, exports and keeps the text", async ({ page }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    const text = await openEditor(page);
    await shoot(page, "markdownpad-phone-write");
    await text.tap({ position: { x: 120, y: 60 } });
    await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
    await after(text, TITLE);
    await page.keyboard.type(", on the train");
    await page.waitForTimeout(150);
    await shoot(page, "markdownpad-phone-typing");
    expect(await barriers(page)).toEqual([]);
    // A phone has no keys for this.
    await page.getByRole("button", { name: "Undo" }).tap();
    await expect(text).toHaveValue(new RegExp(`^# ${TITLE}\n`));
    await page.getByRole("button", { name: "Redo" }).tap();
    await expect(text).toHaveValue(/on the train/);
    await expect(text).toBeFocused();
    await page.getByRole("button", { name: "Done" }).tap();

    await go(page, "Read");
    await expect(printed(page).getByRole("heading", { level: 1 })).toHaveText(`${TITLE}, on the train`);
    await page.waitForTimeout(300);
    await shoot(page, "markdownpad-phone-read");

    await go(page, "Slides");
    const slides = page.getByRole("region", { name: "Slides" });
    await expect(slides.locator(".slide")).toHaveCount(5);
    await page.waitForTimeout(400);
    await shoot(page, "markdownpad-phone-slides");
    await page.getByRole("button", { name: "Show full screen" }).tap();
    const show = page.getByRole("dialog", { name: "Slides" });
    await expect(show).toBeVisible();
    await page.waitForTimeout(400);
    await shoot(page, "markdownpad-phone-show");
    await show.getByRole("button", { name: "Next slide" }).tap();
    await expect(show.getByRole("status")).toHaveText("Slide 2 of 5");
    await show.getByRole("button", { name: "Leave the slides" }).tap();
    await expect(show).toBeHidden();

    const [file] = await Promise.all([page.waitForEvent("download"), take(page, /Markdown file/)]);
    expect(file.suggestedFilename()).toBe(`${TITLE}, on the train.md`);
    await page.getByRole("button", { name: "Export", exact: true }).tap();
    await page.waitForTimeout(200);
    await shoot(page, "markdownpad-phone-export");
    expect(await barriers(page)).toEqual([]);
    await page.keyboard.press("Escape");

    const list = await drawer(page, "Documents");
    await page.waitForTimeout(300);
    await shoot(page, "markdownpad-phone-documents");
    expect(await barriers(page)).toEqual([]);
    await list.getByRole("button", { name: "New document" }).tap();
    await page.getByRole("menuitem", { name: "Recipe" }).tap();
    await expect(page.getByLabel("Document title")).toHaveValue("Pancakes for two");
    await page.waitForTimeout(300);
    await shoot(page, "markdownpad-phone-recipe");

    // The drawer stays open for the next one, and the way back from a deletion is within reach in it.
    await drawer(page, "Documents");
    await list.getByRole("button", { name: "Actions for Pancakes for two" }).tap();
    await page.getByRole("menuitem", { name: "Delete" }).tap();
    await expect(page.getByLabel("Document title")).toHaveValue(`${TITLE}, on the train`);
    await page.waitForTimeout(200);
    await shoot(page, "markdownpad-phone-deleted");
    await list.locator(".k-toasts").getByRole("button", { name: "Undo" }).tap();
    await expect(list.getByRole("button", { name: /^Pancakes for two/ })).toBeVisible();
    await expect(page.getByLabel("Document title")).toHaveValue("Pancakes for two");
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();

    await page.getByRole("button", { name: "Menu", exact: true }).tap();
    await page.waitForTimeout(200);
    expect(await edges(page)).toHaveLength(1);
    // The way to the other design is seen without scrolling.
    await expect(page.getByRole("link", { name: "Classic design" }).filter({ visible: true })).toBeInViewport({ ratio: 1 });
    await shoot(page, "markdownpad-phone-more");
    expect(await barriers(page)).toEqual([]);
    await page.keyboard.press("Escape");

    await page.waitForTimeout(700);
    await page.reload();
    await expect(typed(page)).toHaveValue(/^# Pancakes for two/);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.waitForTimeout(200);
    await shoot(page, "markdownpad-phone-small");
    expect(problems).toEqual([]);
  });
});
