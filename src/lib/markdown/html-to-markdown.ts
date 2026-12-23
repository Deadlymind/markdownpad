import type TurndownService from "turndown";
import { SOURCE, tidy } from "./pasted";

let service: Promise<TurndownService> | null = null;

/** Turndown knows `left`, `center` and `right` as an attribute only. */
function ruleBelow(cell: HTMLTableCellElement): string {
  const align = cell.align || cell.style.textAlign;
  return align === "center" ? ":---:" : align === "right" ? "---:" : align === "left" ? ":---" : "---";
}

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
  td.use([gfm.highlightedCodeBlock, gfm.taskListItems]);

  // In a text, "<div>" and "&nbsp;" are words, and would vanish from the page as markup. Addresses keep their signs.
  const escape = td.escape.bind(td);
  td.escape = (text) =>
    text
      .split(/(\bhttps?:\/\/[^\s<>]+)/i)
      .map((part, index) => (index % 2 ? part : escape(part).replace(/<(?=[a-z/!?])|&(?=#?\w+;)/gi, "\\$&")))
      .join("");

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
  td.addRule("struck", { filter: (node) => /^(?:DEL|S|STRIKE)$/.test(node.nodeName), replacement: (content) => `~~${content}~~` });
  // Markdown has no signs of its own for these, and takes the elements as they are.
  td.addRule("small", { filter: ["sup", "sub", "kbd", "mark"], replacement: (content, node) => `<${node.nodeName.toLowerCase()}>${content}</${node.nodeName.toLowerCase()}>` });

  td.addRule("source", {
    filter: (node) => node.localName === SOURCE,
    replacement(_, node) {
      const source = (node as HTMLElement).dataset.source ?? "";
      // More than one line stands by itself.
      return source.includes("\n") ? `\n\n${source}\n\n` : source;
    },
  });

  td.addRule("line", { filter: "br", replacement: (_, node) => ((node as HTMLElement).closest("td, th") ? "<br>" : "  \n") });
  td.addRule("cell", { filter: ["td", "th"], replacement: (content) => ` ${content.trim().replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|")} |` });
  td.addRule("row", {
    filter: "tr",
    replacement(content, node) {
      const row = node as HTMLTableRowElement;
      const head = row.closest("table")?.rows[0] === row;
      return `\n|${content}${head ? `\n|${[...row.cells].map((cell) => ` ${ruleBelow(cell)} |`).join("")}` : ""}`;
    },
  });
  td.addRule("rows", { filter: ["thead", "tbody", "tfoot"], replacement: (content) => content });
  td.addRule("table", { filter: "table", replacement: (content) => `\n\n${content.trim()}\n\n` });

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

/** Converts pasted HTML or rich text to Markdown. The HTML is parsed inertly; nothing in it runs. */
export async function htmlToMarkdown(html: string): Promise<string> {
  const td = await load();
  return td.turndown(tidy(html)).trim();
}
