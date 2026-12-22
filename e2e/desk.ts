// Helpers for the tests of the editor.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";
import { settle } from "./site";

export const typed = (page: Page): Locator => page.getByRole("textbox", { name: "Markdown source" });
export const printed = (page: Page): Locator => page.getByRole("region", { name: "Preview" });
export const line = (page: Page): Locator => page.getByRole("separator", { name: "Resize editor and preview" });

/** Opens the editor and waits until a document lies on the desk. */
export async function openEditor(page: Page, address = "/editor/"): Promise<Locator> {
  await page.goto(address);
  await expect(page.locator(".desk[data-ready]")).toBeVisible();
  await expect(typed(page)).toBeAttached();
  await settle(page);
  return typed(page);
}

/** Selects the first place where these words stand. */
export const select = (text: Locator, words: string): Promise<void> =>
  text.evaluate((area: HTMLTextAreaElement, wanted) => {
    const at = area.value.indexOf(wanted);
    if (at === -1) throw new Error(`"${wanted}" is not in the text`);
    area.focus();
    area.setSelectionRange(at, at + wanted.length);
  }, words);

/** Puts the caret behind these words. */
export const after = (text: Locator, words: string): Promise<void> =>
  text.evaluate((area: HTMLTextAreaElement, wanted) => {
    const at = area.value.indexOf(wanted);
    if (at === -1) throw new Error(`"${wanted}" is not in the text`);
    area.focus();
    area.setSelectionRange(at + wanted.length, at + wanted.length);
  }, words);

/** Opens the drawer, if it is not open, at one of its three lists. */
export async function drawer(page: Page, tab: "Documents" | "Outline" | "Versions"): Promise<Locator> {
  const list = page.locator("#drawer");
  if (!(await list.isVisible())) await page.getByRole("button", { name: "Documents", exact: true }).click();
  await list.getByRole("tab", { name: tab }).click();
  return list;
}

/** Picks something in the Export panel. */
export async function take(page: Page, name: RegExp): Promise<void> {
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page.getByRole("dialog", { name: "Export" }).getByRole("button", { name }).click();
}

/** What a screen reader or a weak eye would stumble over in the state the page is in. */
export async function barriers(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return violations.filter(({ impact }) => impact === "serious" || impact === "critical").map(({ id, nodes }) => `${id}: ${nodes.slice(0, 4).map((node) => `${node.target.join(" ")} ${node.any[0]?.message ?? ""}`).join(" | ")}`);
}
