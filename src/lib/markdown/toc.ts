import type { Heading } from "./engine";

export const TOC_START = "<!-- toc -->";
export const TOC_END = "<!-- /toc -->";
const TOC_BLOCK = /<!-- toc -->[\s\S]*?<!-- \/toc -->/;

function escapeLabel(text: string): string {
  // Heading text is plain text here. Left as it is, a heading such as "The <script> tag" put a raw tag into
  // the list and the rest of the document vanished from the preview and the exports.
  return text.replace(/[\\[\]<>*_`~$&]/g, "\\$&");
}

/**
 * A nested list of links to the headings, wrapped in marker comments so that it can be found
 * and refreshed later. The document title (a single leading H1) is left out.
 */
export function buildToc(headings: Heading[]): string {
  let items = headings;
  const h1s = headings.filter((h) => h.level === 1);
  if (h1s.length === 1 && headings[0]?.level === 1) items = headings.slice(1);
  if (items.length === 0) return `${TOC_START}\n${TOC_END}`;
  const top = Math.min(...items.map((h) => h.level));
  const lines = items.map((h) => `${"  ".repeat(h.level - top)}- [${escapeLabel(h.text)}](#${h.slug})`);
  return `${TOC_START}\n${lines.join("\n")}\n${TOC_END}`;
}

/** The position of an existing table of contents in the source, if there is one. */
export function findToc(source: string): { from: number; to: number } | null {
  const match = TOC_BLOCK.exec(source);
  return match ? { from: match.index, to: match.index + match[0].length } : null;
}
