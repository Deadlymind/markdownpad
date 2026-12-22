// The main journeys through this app, in a real browser.
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { settle, shoot, sizes, watch } from "./site";

const line = "[role=slider][aria-label='Line between the Markdown and the page']";

test.describe("the line on the home page", () => {
  test("comes in, and moves by keyboard and by mouse", async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize(sizes.desktop);
    await page.goto("/");
    const slider = page.locator(line);
    await expect(slider).toHaveAttribute("aria-valuenow", "50");
    await settle(page, 1200);

    await slider.focus();
    await page.keyboard.press("Shift+ArrowRight");
    await expect(slider).toHaveAttribute("aria-valuenow", "60");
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
    await expect(page.locator(line)).toHaveAttribute("aria-valuenow", "50");
    await settle(page, 1200);
    const hero = page.locator(".hero");
    await hero.locator(".live-page li").last().click({ position: { x: 380, y: 12 } });
    const box = hero.getByRole("textbox", { name: "Markdown source" });
    await expect(box).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.type(", like this");
    await expect(hero.locator(".live-page li").last()).toHaveText("Your turn: click here and write, like this");
    await page.keyboard.press("Enter");
    await page.keyboard.type("One more for the list");
    await expect(hero.locator(".live-page li")).toHaveCount(4);
    await page.waitForTimeout(200);
    await shoot(page, "markdownpad-home-writing");
    await page.keyboard.press("Shift+ArrowUp");
    await page.keyboard.press("Shift+ArrowUp");
    await page.waitForTimeout(100);
    await shoot(page, "markdownpad-home-selection");
    expect(problems).toEqual([]);
  });

  test("draws the diagram again when its text changes", async ({ page }) => {
    const problems = watch(page);
    mkdirSync("e2e/.shots", { recursive: true });
    for (const [size, name] of [["desktop", "wide"], ["phone", "tall"]] as const) {
      await page.setViewportSize(sizes[size]);
      await page.goto("/");
      await expect(page.locator(line)).toHaveAttribute("aria-valuenow", "50");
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
