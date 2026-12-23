// The finished page, wherever it is shown: beside the text, on paper, on slides.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { openEditor, printed, take, typed } from "./desk";
import { shoot, sizes, watch } from "./site";

const row = (words: string[]) => `| ${words.join(" | ")} |`;
const twelve = (word: string) => Array.from({ length: 12 }, (_, at) => `${word} ${at + 1}`);
const table = [row(twelve("Quarter")), row(twelve("x").map(() => "---")), row(twelve("1234567")), row(twelve("7654321"))].join("\n");
const formula = `$$\n${Array.from({ length: 22 }, (_, at) => `\\frac{a_{${at}}}{b_{${at}}}`).join(" + ")}\n$$`;
const code = `\`\`\`js\nconst long = "${"many words ".repeat(24)}";\n\`\`\``;
const wide = [`# Wide things`, table, "---", formula, "---", code].join("\n\n");

/** What stands beyond the edge of the text, or has to be scrolled to be read. Neither works on paper and on a wall. */
const cutOff = (page: Page, bodies: string): Promise<string[]> =>
  page.locator(bodies).evaluateAll((all) =>
    all.flatMap((body) => {
      const edge = body.getBoundingClientRect().right;
      // On a small picture of a slide everything is smaller, the tolerance too.
      const pixel = body.getBoundingClientRect().width / (body as HTMLElement).offsetWidth;
      return [...body.querySelectorAll<HTMLElement>("*:not(.katex-mathml, .katex-mathml *, svg *)")]
        .filter((one) => one.getBoundingClientRect().right > edge + 2.5 * pixel || (getComputedStyle(one).overflowX !== "visible" && one.scrollWidth > one.clientWidth + 1))
        .slice(0, 3)
        .map((one) => `${one.tagName.toLowerCase()}.${one.className} ends at ${Math.round(one.getBoundingClientRect().right)} of ${Math.round(edge)}, needs ${one.scrollWidth} of ${one.clientWidth}`);
    }),
  );

for (const look of ["Book", "GitHub", "Compact"] as const) {
  test(`cuts nothing off on paper and on slides: ${look}`, async ({ page, context }) => {
    const problems = watch(page);
    await page.setViewportSize(sizes.desktop);
    const text = await openEditor(page);
    await text.fill(wide);
    const side = printed(page);
    if (look !== "Book") {
      await page.getByRole("button", { name: "Page style" }).click();
      await page.getByRole("menuitemradio", { name: new RegExp(`^${look}`) }).click();
    }
    await expect(side.locator(".md-math-block[data-rendered]")).toBeVisible();
    const get = async (name: RegExp) => {
      const [file] = await Promise.all([page.waitForEvent("download"), take(page, name)]);
      return readFileSync(await file.path(), "utf8");
    };

    // Paper is as wide as A4 without its margins.
    const paper = await context.newPage();
    await paper.setViewportSize({ width: 657, height: 960 });
    await paper.emulateMedia({ media: "print" });
    await paper.setContent(await get(/Web page/));
    await paper.evaluate(() => document.fonts.ready);
    expect(await cutOff(paper, ".md-body")).toEqual([]);
    // Smaller, but not smaller than it has to be.
    const share = await paper.locator("table").evaluate((element) => element.getBoundingClientRect().width / (element.parentElement as HTMLElement).clientWidth);
    expect(share).toBeGreaterThan(0.85);
    mkdirSync("e2e/.shots", { recursive: true });
    writeFileSync(`e2e/.shots/markdownpad-wide-${look.toLowerCase()}.pdf`, await paper.pdf({ preferCSSPageSize: true }));
    // On a screen the same file is read as before.
    await paper.emulateMedia({ media: "screen" });
    expect(await paper.locator("table").evaluate((element) => parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThan(12);

    await paper.setViewportSize({ width: 1280, height: 720 });
    await paper.setContent(await get(/Slides/));
    await paper.evaluate(() => document.fonts.ready);
    await expect(paper.locator(".md-stage")).toHaveCount(3);
    await paper.waitForTimeout(150);
    expect(await cutOff(paper, ".md-stage > .md-body")).toEqual([]);
    await shoot(paper, `markdownpad-wide-slide-${look.toLowerCase()}`);

    await page.keyboard.press("Alt+5");
    await expect(page.locator(".deck-list .md-stage")).toHaveCount(3);
    await page.waitForTimeout(300);
    expect(await cutOff(page, ".deck-list .md-stage > .md-body")).toEqual([]);
    await shoot(page, `markdownpad-wide-deck-${look.toLowerCase()}`);
    expect(problems).toEqual([]);
  });
}

test("says so when a slide is too full, and only then", async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
  const text = await openEditor(page);
  const points = (count: number) => Array.from({ length: count }, (_, at) => `- Point number ${at + 1}`).join("\n");
  await text.fill(`# Fits\n\n${points(14)}\n\n---\n\n# Too much\n\n${points(60)}\n`);
  await page.keyboard.press("Alt+5");
  const slides = page.locator(".deck-list .slide");
  await expect(slides).toHaveCount(2);
  const note = page.getByText("Not everything fits on this slide");
  await expect(slides.nth(1).locator(note)).toBeVisible();
  await expect(slides.nth(0).locator(note)).toBeHidden();
  // What is missing is missing at the end.
  const top = (selector: string) => slides.nth(1).locator(selector).evaluate((element) => element.getBoundingClientRect().top);
  expect(await top(".md-h1")).toBeGreaterThan(await top(".md-stage"));
  await shoot(page, "markdownpad-slide-full");
});

test("a link in the text never leaves the editor", async ({ page, context }) => {
  const problems = watch(page);
  const text = await openEditor(page);
  await text.fill(`[Empty]() then [beside](notes.md) then [up](/faq/) then [there](#below)\n\n${"A line.\n\n".repeat(60)}# Below\n`);
  const side = printed(page);
  const address = page.url();
  await side.getByRole("link", { name: "Empty" }).click();
  await expect(page.getByText("This link has no address yet")).toBeVisible();
  for (const [name, to] of [["beside", "notes.md"], ["up", "/faq/"]] as const) {
    await side.getByRole("link", { name }).click();
    await expect(page.getByText("This link leads to a file beside your document")).toBeVisible();
    await expect(page.getByText(`“${to}” is not here in the editor`)).toBeVisible();
  }
  await side.getByRole("link", { name: "there" }).click();
  await expect(side.getByRole("heading", { name: "Below" })).toBeInViewport();
  expect(page.url()).toBe(address);
  expect(context.pages()).toHaveLength(1);
  await expect(text).toHaveValue(/^\[Empty\]/);
  expect(problems).toEqual([]);
});

test("says what is wrong with a formula", async ({ page }) => {
  const text = await openEditor(page);
  await text.fill("Before\n\n$$\n\\half + 1\n$$\n\nInside $\\halb$ a sentence.\n\n$$\n\\frac{1}{2\n$$\n\n$$\nx + y}\n$$\n");
  const side = printed(page);
  await expect(side.getByText("Unknown command \\half")).toBeVisible();
  await expect(side.getByText("Could not typeset this formula — Something is missing at the end, such as a closing brace.")).toBeVisible();
  await expect(side.getByText("Could not typeset this formula — Check the syntax at position 6.")).toBeVisible();
  await expect(side.locator("p .md-math")).toHaveAttribute("title", "Unknown command \\halb");
  await shoot(page, "markdownpad-formula-error");
  await text.fill("$$\n\\tfrac12 + 1\n$$\n");
  await expect(side.locator(".katex-display")).toBeVisible();
  await expect(side.locator(".md-diagram-error")).toHaveCount(0);
});

test("a note that is mentioned twice has one number, and every place can be gone back to", async ({ page }) => {
  const text = await openEditor(page);
  await text.fill("First[^a], then another[^b], then the first again[^a].\n\n[^a]: The first.\n[^b]: The other.\n");
  const side = printed(page);
  await expect(side.locator(".footnote-ref")).toHaveText(["[1]", "[2]", "[1]"]);
  await expect(side.locator(".footnote-item").first().locator(".footnote-backref")).toHaveCount(2);
  await expect(side.locator(".footnote-item").nth(1).locator(".footnote-backref")).toHaveCount(1);
});

test("the text can be written when the part that sets the page does not arrive", async ({ page }) => {
  // Everything the page itself names comes. What it asks for later does not.
  const markup = await (await page.request.get("/editor/")).text();
  const named = new Set([...markup.matchAll(/\/_next\/static\/chunks\/[^"\\?]+\.js/g)].map(([file]) => file));
  await page.route("**/_next/static/chunks/*.js*", (route) => (named.has(new URL(route.request().url()).pathname) ? route.continue() : route.abort()));
  await page.goto("/editor/");
  await expect(page.locator(".desk[data-ready]")).toBeVisible();
  await expect(page.getByText("This part of the editor could not be loaded")).toBeVisible();
  await typed(page).fill("# Written all the same\n");
  await expect(page.locator(".status-count")).toContainText("4 words");
  await shoot(page, "markdownpad-part-missing");
  await page.unrouteAll();
  await page.getByRole("button", { name: "Load again" }).click();
  await expect(printed(page).getByRole("heading", { level: 1 })).toHaveText("Written all the same");
  await expect(typed(page)).toHaveValue("# Written all the same\n");
});
