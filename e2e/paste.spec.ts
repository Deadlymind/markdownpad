// What is pasted from other programs arrives as the Markdown someone would have typed.
import { expect, type Locator, type Page, test } from "@playwright/test";
import { openEditor, printed } from "./desk";
import { shoot, watch } from "./site";

/** Puts HTML on the clipboard the way a program does it, and pastes it. Tells whether the app has taken it. */
const paste = (text: Locator, html: string): Promise<boolean> =>
  text.evaluate((area: HTMLTextAreaElement, markup) => {
    const data = new DataTransfer();
    data.setData("text/html", markup);
    data.setData("text/plain", "only plain text");
    area.focus();
    return !area.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, html);

/** Google Docs writes every piece of text as a span with all its looks, inside a bold element that is not bold. */
const piece = (words: string, look = "") =>
  `<span style="font-size:11pt;font-family:Arial,sans-serif;color:#000000;background-color:transparent;font-weight:${/bold/.test(look) ? 700 : 400};font-style:${/italic/.test(look) ? "italic" : "normal"};text-decoration:${/gone/.test(look) ? "line-through" : "none"};vertical-align:${/up/.test(look) ? "super" : /down/.test(look) ? "sub" : "baseline"};white-space:pre-wrap;">${words}</span>`;
const docs = (inner: string) => `<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1">${inner}</b>`;
/** Word writes a list as paragraphs, with the sign of the list as text in front. */
const word = (level: number, sign: string, words: string) =>
  `<p class=MsoListParagraphCxSpMiddle style='margin-left:${36 * level}pt;text-indent:-18.0pt;mso-list:l0 level${level} lfo1'><![if !supportLists]><span\nstyle='font-family:Symbol'><span style='mso-list:Ignore'>${sign}<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;\n</span></span></span><![endif]>${words}<o:p></o:p></p>\n`;

const cases: [name: string, html: string, markdown: string][] = [
  ["a pipe in a cell", "<table><tr><th>Sign</th><th>Means</th></tr><tr><td>A|B</td><td><code>a|b</code></td></tr></table>", "| Sign | Means |\n| --- | --- |\n| A\\|B | `a\\|b` |"],
  [
    "a list and lines in a cell",
    "<table><tr><td>Cake</td><td>Needs</td></tr><tr><td>Lemon<br>cake</td><td><ul><li>eggs</li><li>two <b>lemons</b></li></ul></td></tr></table>",
    "| Cake | Needs |\n| --- | --- |\n| Lemon<br>cake | • eggs<br>• two **lemons** |",
  ],
  [
    "cells that span others",
    "<table><tr><th colspan=2>Name</th><th>Age</th></tr><tr><td rowspan=2>Ada</td><td>Lovelace</td><td>36</td></tr><tr><td>Byron</td><td>8</td></tr></table>",
    "| Name |  | Age |\n| --- | --- | --- |\n| Ada | Lovelace | 36 |\n|  | Byron | 8 |",
  ],
  [
    "bare rows from Excel",
    "<html><body><table><!--StartFragment--><col width=64><tr height=20><td>Name</td><td align=right>1</td></tr><tr><td>Two</td><td align=right>2</td></tr><!--EndFragment--></table></body></html>",
    "| Name | 1 |\n| --- | ---: |\n| Two | 2 |",
  ],
  [
    "text from Google Docs",
    docs(`<p dir="ltr">${piece("Plain, ")}${piece("bold", "bold")}${piece(", ")}${piece("both", "bold italic")}${piece(" and ")}${piece("gone", "gone")}${piece(". 10")}${piece("3", "up")}</p><p dir="ltr">${piece("Next", "bold")}${piece(" part", "bold")}</p>`),
    "Plain, **bold**, ***both*** and ~~gone~~. 10<sup>3</sup>\n\n**Next part**",
  ],
  [
    "lists from Google Docs",
    docs(`<ul><li dir="ltr" aria-level="1"><p role="presentation">${piece("One")}</p></li><ul><li aria-level="2"><p>${piece("One and a half")}</p></li></ul><li><p>${piece("Two", "bold")}</p></li></ul>`),
    "- One\n  - One and a half\n- **Two**",
  ],
  [
    "lists from Word",
    `<html xmlns:o="urn:schemas-microsoft-com:office:office"><body><!--StartFragment--><p class=MsoNormal>Buy:<o:p></o:p></p>\n${word(1, "·", "milk")}${word(2, "o", "from the farm")}${word(1, "·", "bread and <b>butter</b>")}<p class=MsoNormal>Then:<o:p></o:p></p>\n${word(1, "1.", "wash")}${word(1, "2.", "cut")}<!--EndFragment--></body></html>`,
    "Buy:\n\n- milk\n  - from the farm\n- bread and **butter**\n\nThen:\n\n1. wash\n2. cut",
  ],
  [
    "links, the ones that lead nowhere without their address",
    '<p><a href="javascript:alert(1)">Press</a> <a href="https://example.org/a_b">here</a> <a href=" JavaScript:x">or there</a></p>',
    "Press [here](https://example.org/a_b) or there",
  ],
  ["words that look like markup", "<p><b>Use</b> the &lt;div&gt; tag, &amp;nbsp; and a &lt; b; see https://example.org/a_b_c and x_y</p>", "**Use** the \\<div> tag, \\&nbsp; and a < b; see https://example.org/a_b_c and x\\_y"],
  ["code with empty lines", "<pre>one\n\n\n  two</pre><pre><code class='language-js'>a &lt; b<br>c</code></pre>", "```\none\n\n\n  two\n```\n\n```js\na < b\nc\n```"],
  [
    "formulas from a page that sets them with KaTeX",
    '<p>So <span class="katex"><span class="katex-mathml"><math><semantics><mrow><mi>x</mi></mrow><annotation encoding="application/x-tex">x_1^2</annotation></semantics></math></span><span class="katex-html" aria-hidden="true">x12</span></span> it is</p>',
    "So $x_1^2$ it is",
  ],
  [
    // The browser leaves out what was typed, because nobody sees it. MathML is what remains.
    "formulas copied from such a page",
    '<p>So <span class="katex"><span class="katex-mathml"><math xmlns="http://www.w3.org/1998/Math/MathML"><semantics><mrow><msubsup><mi>x</mi><mn>1</mn><mn>2</mn></msubsup><mo>−</mo><mfrac><mi>α</mi><mn>2</mn></mfrac></mrow></semantics></math></span><span class="katex-html" aria-hidden="true">x12​−2α​</span></span> and</p><span class="katex-display"><span class="katex"><span class="katex-mathml"><math display="block"><semantics><mrow><munderover><mo>∑</mo><mrow><mi>i</mi><mo>=</mo><mn>1</mn></mrow><mi>n</mi></munderover><msqrt><mi>i</mi></msqrt></mrow></semantics></math></span><span class="katex-html" aria-hidden="true">i=1∑n​i​</span></span></span><p>end</p>',
    "So $x_1^2-\\frac{\\alpha}{2}$ and\n\n$$\n\\sum_{i=1}^n\\sqrt{i}\n$$\n\nend",
  ],
  ["a list from Word and nothing else", `<html xmlns:o="urn:schemas-microsoft-com:office:office"><body>${word(1, "·", "milk")}${word(1, "·", "bread")}</body></html>`, "- milk\n- bread"],
];

test("text from other programs becomes Markdown", async ({ page }) => {
  const problems = watch(page);
  const text = await openEditor(page);
  for (const [name, html, markdown] of cases) {
    await text.fill("");
    expect.soft(await paste(text, html), name).toBe(true);
    await expect.soft(text, name).toHaveValue(markdown);
  }
  // One step back, and the text is as it was before the paste.
  await text.press("Control+z");
  await expect(text).toHaveValue("");
  // Words without formatting are left to the browser, which pastes them as they are.
  expect(await paste(text, '<meta charset="utf-8"><span style="color: rgb(0, 0, 0); font-weight: 400;">Hello</span>')).toBe(false);
  expect(problems).toEqual([]);
});

const own = "# Own page\n\nA formula $a_1^2 + b$ here, *soft* and **loud**, `code`.\n\n$$\n\\frac12 \\text{ of it}\n$$\n\n```mermaid\ngraph LR\n  A[One] --> B[Two]\n```\n\n- [x] done\n- [ ] open\n  - below\n\n| A | B |\n| --- | ---: |\n| 1 | 2\\|3 |\n\n```js\nconst a = 1;\n\n\nconst b = 2;\n```\n\n> Quote";

test("the finished page, copied and pasted, is the text it was made from", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const text = await openEditor(page);
  await text.fill(own);
  const side = printed(page);
  await expect(side.getByRole("heading", { name: "Own page" })).toBeVisible();
  await expect(side.locator(".katex")).toHaveCount(2);
  await expect(side.locator(".hljs-keyword")).toHaveCount(2);
  await expect(side.locator(".md-mermaid svg")).toBeVisible();
  await copyAll(page);
  await text.fill("");
  await text.focus();
  await page.keyboard.press("Control+v");
  await expect(text).toHaveValue(own);
  await expect(side.locator(".katex")).toHaveCount(2);
  await shoot(page, "markdownpad-pasted-back");
});

async function copyAll(page: Page): Promise<void> {
  await page.evaluate(() => getSelection()?.selectAllChildren(document.querySelector(".page-frame .md-body") as Element));
  await page.keyboard.press("Control+c");
}
