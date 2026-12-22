// The home page: one document on both sides of a line, which moves and can be written on.
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { overflow, settle, shoot, sizes, watch } from "./site";

const line = "[role=slider][aria-label='Line between the Markdown and the page']";

test.describe("the line on the home page", () => {
  test("comes in, and moves by keyboard and by mouse", async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize(sizes.desktop);
    await page.goto("/");
    const slider = page.locator(line);
    await expect(slider).toHaveAttribute("aria-valuenow", "45");
    await settle(page, 1200);

    await slider.focus();
    await page.keyboard.press("Shift+ArrowRight");
    await expect(slider).toHaveAttribute("aria-valuenow", "55");
    await page.keyboard.press("Home");
    await expect(slider).toHaveAttribute("aria-valuenow", "0");
    await page.keyboard.press("End");
    await expect(slider).toHaveAttribute("aria-valuenow", "100");
    await page.waitForTimeout(300);
    await shoot(page, "markdownpad-home-typed");

    const box = await slider.boundingBox();
    if (!box) throw new Error("no slider");
    await page.mouse.move(1428, 600);
    await page.mouse.down();
    await page.mouse.move(1000, 600, { steps: 4 });
    await page.mouse.move(360, 600, { steps: 4 });
    await page.mouse.up();
    await expect(slider).toHaveAttribute("aria-valuenow", /^2[4-6]$/);
    await shoot(page, "markdownpad-home-quarter");
    expect(problems).toEqual([]);
  });

  test("takes what is written on either side", async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize(sizes.desktop);
    await page.goto("/");
    await expect(page.locator(line)).toHaveAttribute("aria-valuenow", "45");
    await settle(page, 1200);
    const hero = page.locator(".hero");
    // On the right of the line stands the page, behind the last word of its last item.
    const item = hero.locator(".live-page li").last();
    const room = await item.boundingBox();
    if (!room) throw new Error("no item");
    await item.click({ position: { x: room.width - 40, y: 12 } });
    const box = hero.getByRole("textbox", { name: "Markdown source" });
    await expect(box).toBeFocused();
    await page.keyboard.type(", like this");
    await expect(hero.locator(".live-page li").last()).toHaveText("Your turn: click here and write, like this");
    await page.keyboard.press("Enter");
    await page.keyboard.type("One more for the list");
    await expect(hero.locator(".live-page li")).toHaveCount(3);
    await page.keyboard.press("Control+z");
    await expect(hero.locator(".live-page li").last()).toHaveText("");
    await page.keyboard.press("Control+y");
    await expect(hero.locator(".live-page li").last()).toHaveText("One more for the list");
    await page.waitForTimeout(200);
    await shoot(page, "markdownpad-home-writing");
    await page.keyboard.press("Shift+ArrowUp");
    await page.keyboard.press("Shift+ArrowUp");
    await page.waitForTimeout(100);
    await shoot(page, "markdownpad-home-selection");

    // On its left the same words are typed, and a click lands between two of their letters.
    const typed = hero.locator(".typed", { hasText: "into" }).first();
    const place = await typed.boundingBox();
    if (!place) throw new Error("no typed word");
    await page.mouse.click(place.x + 1, place.y + place.height / 2);
    await page.keyboard.type("right ");
    await expect(hero.locator(".live-page > p").first()).toContainText("they turn right into type");

    // What was written comes back even after the first text has been put back.
    await hero.getByRole("button", { name: "Put the first text back" }).click();
    await expect(hero.locator(".live-page li")).toHaveCount(2);
    await box.focus();
    await page.keyboard.press("Control+z");
    await expect(hero.locator(".live-page li")).toHaveCount(3);
    await expect(hero.locator(".live-page > p").first()).toContainText("they turn right into type");
    expect(problems).toEqual([]);
  });

  test("stands on the other side for whoever reads from the right", async ({ page }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    for (const [language, size] of [["ar", "desktop"], ["ar", "phone"], ["de", "desktop"], ["de", "phone"]] as const) {
      const { width } = sizes[size];
      await page.setViewportSize(sizes[size]);
      await page.goto(`/?lang=${language}`);
      await page.waitForFunction((wanted) => document.documentElement.lang === wanted, language);
      const slider = page.locator(line);
      await expect(slider).toHaveAttribute("aria-valuenow", "45");
      await settle(page, 1200);
      const box = await slider.boundingBox();
      if (!box) throw new Error("no slider");
      const share = (box.x + box.width / 2) / width;
      expect(Math.abs(share - (language === "ar" ? 0.55 : 0.45))).toBeLessThan(0.02);
      await shoot(page, `markdownpad-home-${language}-${size}`);
      if (language !== "ar" || size !== "desktop") continue;
      await slider.focus();
      await page.keyboard.press("Shift+ArrowLeft");
      await expect(slider).toHaveAttribute("aria-valuenow", "55");
      await shoot(page, "markdownpad-home-ar-whole", true);
    }
    expect(problems).toEqual([]);
  });

  test("fits windows between the usual ones", async ({ page }) => {
    const problems = watch(page);
    for (const [width, height] of [[1024, 768], [768, 1024], [360, 640]]) {
      await page.setViewportSize({ width, height });
      await page.goto("/");
      await expect(page.locator(line)).toHaveAttribute("aria-valuenow", "45");
      await settle(page, 1200);
      expect(await overflow(page)).toEqual([]);
      await shoot(page, `markdownpad-home-${width}`);
    }
    expect(problems).toEqual([]);
  });

  test("knows the way when an address leads nowhere", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await page.goto("/nowhere/");
    await settle(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page could not be found");
    await shoot(page, "markdownpad-404");
    await page.setViewportSize(sizes.phone);
    await settle(page);
    expect(await overflow(page)).toEqual([]);
    await shoot(page, "markdownpad-404-phone");
    await page.getByRole("link", { name: "Open the editor" }).click();
    await expect(page).toHaveURL(/\/editor\/$/);
  });

  test("draws the diagram again when its text changes", async ({ page }) => {
    const problems = watch(page);
    mkdirSync("e2e/.shots", { recursive: true });
    for (const [size, name] of [["desktop", "wide"], ["phone", "tall"]] as const) {
      await page.setViewportSize(sizes[size]);
      await page.goto("/");
      await expect(page.locator(line)).toHaveAttribute("aria-valuenow", "45");
      const diagram = page.locator(`.diagram.${name}`);
      await diagram.scrollIntoViewIfNeeded();
      const box = diagram.getByRole("textbox");
      await box.focus();
      await page.keyboard.press("Control+End");
      await page.keyboard.type(" Truly.");
      const drawing = diagram.locator(".md-mermaid svg[id^=md-mermaid]");
      await expect(drawing).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(400);
      await shoot(page, `markdownpad-home-diagram-${name}`);
      writeFileSync(`e2e/.shots/diagram-${name}.svg.txt`, await drawing.evaluate((svg) => svg.outerHTML));
    }
    expect(problems).toEqual([]);
  });
});
