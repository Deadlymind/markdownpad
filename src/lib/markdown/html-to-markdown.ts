import type TurndownService from "turndown";

let service: Promise<TurndownService> | null = null;

async function make(): Promise<TurndownService> {
  const [turndown, gfm] = await Promise.all([import("turndown"), import("turndown-plugin-gfm")]);
  const td = new turndown.default({
    headingStyle: "atx",
    hr: "---",
    bulletListMarker: "-",
    codeBlockStyle: "fenced",
    emDelimiter: "*",
    strongDelimiter: "**",
    linkStyle: "inlined",
  });
  td.use(gfm.gfm);
  // Turndown pads list markers to four columns ("-   item"); one space reads better and nests
  // by the width of the marker, which is what the editor's own list commands produce.
  td.addRule("compactListItem", {
    filter: "li",
    replacement(content, node, options) {
      const parent = node.parentNode as HTMLElement | null;
      let marker = `${options.bulletListMarker} `;
      if (parent?.nodeName === "OL") {
        const start = Number(parent.getAttribute("start")) || 1;
        marker = `${start + Array.prototype.indexOf.call(parent.children, node)}. `;
      }
      const body = content
        .replace(/^\n+/, "")
        .replace(/\n+$/, "\n")
        .replace(/^(\[[ x]\]) +/, "$1 ")
        .replace(/\n(?!\n|$)/g, `\n${" ".repeat(marker.length)}`);
      return marker + body + (node.nextSibling && !/\n$/.test(body) ? "\n" : "");
    },
  });
  td.remove(["script", "style", "noscript", "iframe", "object", "embed", "template", "head", "title", "meta", "link"]);
  return td;
}

function load(): Promise<TurndownService> {
  service ??= make().catch((error: unknown) => {
    // Offline, perhaps. The next paste asks again.
    service = null;
    throw error;
  });
  return service;
}

const FORMATTING = /<(?:a|b|strong|i|em|h[1-6]|ul|ol|li|table|img|pre|code|blockquote|del|s|strike|hr)\b/i;

/**
 * Whether clipboard HTML carries formatting worth converting. Plain text copied from a web page
 * usually arrives wrapped in a few `<span>`s; that is pasted as text.
 */
export function hasRichFormatting(html: string): boolean {
  return FORMATTING.test(html);
}

/** Converts pasted HTML or rich text to Markdown. The HTML is parsed inertly; nothing in it runs. */
export async function htmlToMarkdown(html: string): Promise<string> {
  const td = await load();
  // Word and Google Docs wrap the real content in comment markers.
  let fragment = /<!--StartFragment-->([\s\S]*?)<!--EndFragment-->/.exec(html)?.[1] ?? html;
  // Excel puts the markers inside its <table>, so the fragment is bare rows, which a parser drops.
  if (/^\s*<(?:col|colgroup|thead|tbody|tr)\b/i.test(fragment)) fragment = `<table>${fragment}</table>`;
  const parsed = new DOMParser().parseFromString(fragment, "text/html");
  // Google Docs marks bold with a wrapper that has font-weight: normal; unwrap it so the whole
  // paste does not turn bold.
  for (const b of parsed.querySelectorAll<HTMLElement>("b[style*='font-weight:normal'], b[style*='font-weight: normal']")) {
    b.replaceWith(...b.childNodes);
  }
  // Tables copied from Excel, Sheets and Word have no header row markup, and the converter only turns a
  // table into Markdown when it has one: treat the first row as the header.
  for (const table of parsed.querySelectorAll("table")) {
    const first = table.rows[0];
    if (!first || first.parentElement?.nodeName === "THEAD") continue;
    const head = parsed.createElement("thead");
    head.append(first);
    table.prepend(head);
  }
  // A Markdown table cell is one line: Word and Google Docs wrap every cell in <p>, and cells can hold line breaks.
  for (const cell of Array.from(parsed.querySelectorAll("td, th"))) {
    for (const block of Array.from(cell.querySelectorAll("p, div, br"))) block.replaceWith(...Array.from(block.childNodes), " ");
  }
  return td
    .turndown(parsed.body)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
