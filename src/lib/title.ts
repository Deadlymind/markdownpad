import { t } from "@/i18n";
import { frontMatterEnd } from "./live/signs";

/** The title in the front matter, the first heading, or failing that the first line of text. */
export function deriveTitle(content: string): string {
  const lines = content.split("\n", 240);
  const end = frontMatterEnd(lines);
  for (const line of lines.slice(1, end)) {
    const named = /^title:\s*(["']?)(.+?)\1\s*$/i.exec(line)?.[2];
    if (named) return named.slice(0, 80);
  }
  let fallback = "";
  for (const raw of lines.slice(end ? end + 1 : 0, (end ? end + 1 : 0) + 40)) {
    const line = raw.trim();
    if (!line) continue;
    const heading = /^#{1,6}\s+(.+?)\s*#*$/.exec(line);
    const text = (heading ? heading[1] : line)
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[*_`~>#]/g, "")
      .trim();
    if (!text) continue;
    if (heading) return text.slice(0, 80);
    if (!fallback) fallback = text.slice(0, 80);
  }
  return fallback || t("Untitled");
}
