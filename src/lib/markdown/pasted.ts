import { ATTACHMENT_SCHEME } from "@/lib/storage/images";
import { texOf } from "./mathml";

/**
 * HTML from the clipboard or a file, brought into a shape that can become Markdown. Word, Google Docs and
 * spreadsheets have habits of their own, and a cell of a Markdown table is one line. The document this
 * works on is inert: nothing in it runs, and nothing is fetched.
 */

/** Addresses that would run something, or mean nothing outside the place they come from. */
const NOWHERE = /^\s*(?:javascript|vbscript|data|file|blob|about):/i;
const HEADINGS = "h1, h2, h3, h4, h5, h6";
/** What stands on lines of its own. */
const BLOCKS = `address, article, aside, blockquote, dd, div, dl, dt, figcaption, figure, footer, ${HEADINGS}, header, hr, li, main, nav, ol, p, pre, section, table, tbody, tfoot, thead, tr, ul`;

/** Looks that Google Docs writes into spans: the element that means the same, where it is not needed, and how to tell. */
const LOOKS: readonly [name: string, needless: string, is: (style: CSSStyleDeclaration) => boolean][] = [
  ["strong", `strong, b, thead, ${HEADINGS}`, ({ fontWeight }) => fontWeight === "bold" || Number(fontWeight) >= 600],
  ["em", "em, i", ({ fontStyle }) => fontStyle === "italic"],
  ["s", "s, del, strike", ({ textDecoration }) => textDecoration.includes("line-through")],
  ["sup", "sup", ({ verticalAlign }) => verticalAlign === "super"],
  ["sub", "sub", ({ verticalAlign }) => verticalAlign === "sub"],
];

const unwrap = (element: Element): void => element.replaceWith(...element.childNodes);
/** All of them are collected first, because most of these jobs move or remove what they find. */
const each = (root: ParentNode, selector: string, job: (element: HTMLElement) => void): void => [...root.querySelectorAll<HTMLElement>(selector)].forEach(job);

/** Word has paragraphs where a list should be. The level stands in the style, and the sign in front is text. */
function wordLists(root: HTMLElement): void {
  const { ownerDocument: page } = root;
  let open: HTMLElement[] = [];
  each(root, "p[style*='mso-list']", (line) => {
    const level = /mso-list:\s*l\d+\s+level(\d+)/.exec(line.getAttribute("style") ?? "");
    if (!level) return;
    const sign = line.querySelector("span[style*='mso-list:Ignore'], span[style*='mso-list: Ignore']");
    // "3.", "(b)", or "2.1." in a list below another. Anything else is a bullet.
    const number = /(?:(\d+)[.)]?|\b[a-z]{1,6}[.)])\s*$/i.exec(sign?.textContent ?? "");
    const kind = number ? "ol" : "ul";
    // Something else has stood in between, so this is another list.
    if (line.previousElementSibling !== open[0]) open = [];
    const depth = Math.min(Number(level[1]), open.length + 1);
    open.length = Math.min(open.length, depth);
    if (open[depth - 1]?.localName !== kind) {
      const list = page.createElement(kind);
      if (Number(number?.[1]) > 1) list.setAttribute("start", String(Number(number?.[1])));
      if (depth > 1) open[depth - 2].lastElementChild?.append(list);
      else line.before(list);
      open[depth - 1] = list;
    }
    sign?.remove();
    const item = page.createElement("li");
    item.append(...line.childNodes);
    open[depth - 1].append(item);
    line.remove();
  });
}

function lists(root: HTMLElement): void {
  wordLists(root);
  // In Google Docs the box of a task is a picture.
  each(root, "li[role='checkbox']", (item) => {
    const box = root.ownerDocument.createElement("input");
    box.type = "checkbox";
    box.toggleAttribute("checked", item.getAttribute("aria-checked") === "true");
    item.querySelector("img[aria-roledescription='checkbox']")?.remove();
    item.prepend(box);
  });
  // Google Docs puts a list below a list, and not into the item it belongs to.
  each(root, ":is(ul, ol) > :is(ul, ol)", (list) => {
    if (list.previousElementSibling?.localName === "li") list.previousElementSibling.append(list);
    else unwrap(list);
  });
  // An item of one paragraph is a line. Otherwise the whole list is set with gaps.
  each(root, "li > p:only-of-type", (line) => {
    if ([...(line.parentElement?.children ?? [])].every((one) => one === line || /^(?:ul|ol|input)$/.test(one.localName))) unwrap(line);
  });
}

/** Everything the spans say with their looks, said with elements. */
function looks(root: HTMLElement): void {
  each(root, "span, font", (span) => {
    let content: Node[] = [...span.childNodes];
    for (const [name, needless, is] of LOOKS) {
      if (!is(span.style) || span.closest(needless)) continue;
      const element = root.ownerDocument.createElement(name);
      element.append(...content);
      content = [element];
    }
    span.replaceWith(...content);
  });
  // Two bold words in a row are one bold passage. Their signs would get into each other's way.
  each(root, "strong, b, em, i, s, del, sup, sub", (one) => {
    for (let next = one.nextSibling; next?.nodeName === one.nodeName; next = one.nextSibling) {
      one.append(...next.childNodes);
      next.remove();
    }
  });
}

/** Makes one line of a cell. Where another line began stands `<br>`, which a table shows as what it is. */
function flatten(cell: HTMLElement): void {
  const { ownerDocument: page } = cell;
  each(cell, "li", (item) => {
    const list = item.parentElement;
    const at = [...(list?.children ?? [])].indexOf(item);
    item.prepend(list?.localName === "ol" ? `${(Number(list.getAttribute("start")) || 1) + at}) ` : "• ");
  });
  // A table inside goes in line by line.
  each(cell, "td, th", (inner) => {
    inner.append(" ");
    unwrap(inner);
  });
  each(cell, BLOCKS, (block) => {
    block.before(page.createElement("br"));
    block.after(page.createElement("br"));
    unwrap(block);
  });
  // A break counts between two lines that say something.
  let last: Element | null = null;
  for (const line of [...cell.querySelectorAll("br"), null]) {
    const range = page.createRange();
    range.selectNodeContents(cell);
    if (last) range.setStartAfter(last);
    if (line) range.setEndBefore(line);
    if (range.toString().trim() || range.cloneContents().querySelector("img")) last = line;
    else (line ?? last)?.remove();
  }
}

/** Gives every row the cells it has on the screen: where one spans others, those are there and empty. */
function square(table: HTMLTableElement): void {
  const empty = () => table.ownerDocument.createElement("td");
  /** For each column, how many rows further down belong to a cell from above. */
  const covered: number[] = [];
  const rows = [...table.rows];
  for (const row of rows) {
    let column = 0;
    for (const cell of [...row.cells]) {
      for (; covered[column] > 0; column++) {
        covered[column]--;
        cell.before(empty());
      }
      for (let more = 1; more < cell.colSpan; more++) cell.after(empty());
      for (const end = column + cell.colSpan; column < end; column++) covered[column] = cell.rowSpan - 1;
    }
    for (; column < covered.length; column++) {
      if (covered[column] > 0) covered[column]--;
      row.append(empty());
    }
  }
  for (const row of rows) while (row.cells.length < covered.length) row.append(empty());
}

function tables(root: HTMLElement): void {
  each(root, "table", (element) => {
    const table = element as HTMLTableElement;
    const { rows } = table;
    // A box around a text is no table.
    if (rows.length === 0 || (rows.length === 1 && rows[0].cells.length === 1)) {
      table.replaceWith(...[...rows].flatMap((row) => [...row.cells].flatMap((cell) => [...cell.childNodes])));
      return;
    }
    if (table.caption) {
      const words = table.ownerDocument.createElement("p");
      words.append(...table.caption.childNodes);
      table.caption.remove();
      table.before(words);
    }
    for (const row of rows) for (const cell of row.cells) flatten(cell);
    square(table);
    // What comes from a spreadsheet has no head. A Markdown table needs one, and that is its first row.
    if (table.tHead) return;
    const [first] = rows;
    table.createTHead().append(first);
  });
}

function code(root: HTMLElement): void {
  each(root, "pre br", (line) => line.replaceWith("\n"));
  each(root, "pre div", (line) => {
    if (!line.textContent?.endsWith("\n")) line.append("\n");
  });
  each(root, "pre", (block) => {
    if (block.firstChild?.nodeName === "CODE") return;
    const inside = root.ownerDocument.createElement("code");
    inside.className = block.querySelector("code")?.className ?? "";
    inside.textContent = block.textContent;
    block.replaceChildren(inside);
  });
  // Nothing in code is a sign for something else.
  each(root, "code", (one) => one.replaceChildren(one.textContent ?? ""));
}

/** The name of an element that stands for something with a source of its own, a formula or a drawing. It is in `data-source`. */
export const SOURCE = "typed-source";

/** What the page of this app shows in its own way: its first heading, its pictures and, like many others, its formulas and drawings. */
function ownWays(root: HTMLElement): void {
  const { ownerDocument: page } = root;
  each(root, "div[role='heading'][aria-level]", (line) => {
    const heading = page.createElement(`h${Math.min(6, Math.max(1, Number(line.getAttribute("aria-level")) || 1))}`);
    heading.append(...line.childNodes);
    line.replaceWith(heading);
  });
  each(root, "img[data-attachment]", (picture) => picture.setAttribute("src", `${ATTACHMENT_SCHEME}${picture.dataset.attachment}`));
  const typed = (shown: Element, source: string) => {
    const signs = page.createElement(SOURCE);
    signs.dataset.source = source;
    // An element without words would be taken for empty.
    signs.append(source);
    shown.replaceWith(signs);
  };
  const formula = (shown: Element, tex: string, display: boolean) => typed(shown, display ? `$$\n${tex}\n$$` : `$${tex}$`);
  each(root, ".md-mermaid[data-source]", (drawing) => typed(drawing, `\`\`\`mermaid\n${drawing.dataset.source?.trim()}\n\`\`\``));
  each(root, ".md-math[data-source]", (one) => formula(one, one.dataset.source?.trim() ?? "", one.classList.contains("md-math-block")));
  // KaTeX and MathJax write every formula twice, for the eyes and for screen readers. The second one is MathML, and may hold what was typed.
  each(root, ".katex, mjx-container, math", (one) => {
    const math = one.localName === "math" ? one : one.querySelector("math");
    if (!math || !root.contains(one)) return;
    const tex = (math.querySelector("annotation[encoding='application/x-tex']")?.textContent ?? texOf(math)).trim();
    if (tex) formula(one.closest(".katex-display") ?? one, tex, one.closest(".katex-display") !== null || math.getAttribute("display") === "block" || one.getAttribute("display") === "true");
  });
}

/** Reads HTML as people see it, and as Markdown can say it. */
export function tidy(html: string): HTMLElement {
  // Word and Google Docs wrap the real content in comment markers.
  let fragment = /<!--StartFragment-->([\s\S]*?)<!--EndFragment-->/.exec(html)?.[1] ?? html;
  // Excel puts the markers inside its <table>, so the fragment is bare rows, which a parser drops.
  if (/^\s*<(?:col|colgroup|thead|tbody|tr)\b/i.test(fragment)) fragment = `<table>${fragment}</table>`;
  const { body } = new DOMParser().parseFromString(fragment, "text/html");
  // Google Docs wraps everything in a <b> that is not bold.
  each(body, "b", (wrapper) => {
    if (/^(?:normal|400)$/.test(wrapper.style.fontWeight)) unwrap(wrapper);
  });
  each(body, "a[href]", (link) => {
    if (NOWHERE.test(link.getAttribute("href") ?? "")) unwrap(link);
  });
  ownWays(body);
  code(body);
  lists(body);
  tables(body);
  looks(body);
  // A heading is one line as well.
  each(body, `:is(${HEADINGS}) br`, (line) => line.replaceWith(" "));
  return body;
}
