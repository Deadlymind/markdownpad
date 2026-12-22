import type { PreviewTheme } from "@/lib/settings";

/**
 * An exported page has to look like the page on screen on a computer that has none of these
 * typefaces. So the file carries them: the very font files this site has loaded, limited to the
 * alphabets the document uses.
 */

type Face = { family: string; variable: string; style: "normal" | "italic" };

const literata = { family: "Literata", variable: "--font-literata" };
const courier = { family: "Courier Prime", variable: "--font-courier" };
const hanken = { family: "Hanken Grotesk", variable: "--font-hanken" };

/** The name this site gives a typeface. The build may have changed it. */
const nameOf = (variable: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(variable).split(",")[0].trim().replace(/^["']|["']$/g, "");

/** "U+0000-00FF, U+0131" against the characters of a text. */
export function covers(range: string, points: ReadonlySet<number>): boolean {
  if (!range.trim()) return true;
  const spans = range.split(",").map((part) => {
    const [from, to] = part.trim().replace(/^U\+/i, "").split("-");
    return [Number.parseInt(from.replaceAll("?", "0"), 16), Number.parseInt((to ?? from).replaceAll("?", "f"), 16)] as const;
  });
  for (const point of points) if (spans.some(([from, to]) => point >= from && point <= to)) return true;
  return false;
}

const read = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the typeface"));
    reader.readAsDataURL(blob);
  });

const embedded = new Map<string, Promise<string>>();
function dataUrl(address: string): Promise<string> {
  let found = embedded.get(address);
  if (!found) {
    found = fetch(address)
      .then((response) => {
        if (!response.ok) throw new Error(`${response.status}`);
        return response.blob();
      })
      .then(read);
    // A file that could not be fetched is fetched again for the next export.
    found.catch(() => embedded.delete(address));
    embedded.set(address, found);
  }
  return found;
}

/** Every @font-face rule of this site, with the address its file is at. */
function* faces(): Generator<{ family: string; style: string; weight: string; range: string; address: string }> {
  for (const sheet of document.styleSheets) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of rules) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const get = (name: string) => rule.style.getPropertyValue(name);
      const file = /url\((["']?)([^"')]+)\1\)/.exec(get("src"))?.[2];
      if (!file) continue;
      yield {
        family: get("font-family").replace(/^["']|["']$/g, ""),
        style: get("font-style") || "normal",
        weight: get("font-weight") || "400",
        range: get("unicode-range"),
        address: new URL(file, sheet.href ?? document.baseURI).href,
      };
    }
  }
}

/** The @font-face rules an exported page needs, with the files inside them. */
export async function carriedFonts(html: string, theme: PreviewTheme): Promise<string> {
  const wanted: Face[] = [];
  const italic = /<(?:em|i|cite|blockquote|dfn|var)\b/i.test(html);
  if (theme === "serif") {
    wanted.push({ ...literata, style: "normal" });
    if (italic) wanted.push({ ...literata, style: "italic" });
    if (/<(?:code|pre|kbd|samp)\b/i.test(html)) wanted.push({ ...courier, style: "normal" });
  } else if (theme === "compact") wanted.push({ ...hanken, style: "normal" });
  if (!wanted.length) return "";

  const points = new Set<number>();
  for (const c of html.replace(/<[^>]*>/g, "")) points.add(c.codePointAt(0) ?? 0);
  const all = [...faces()];
  const rules = await Promise.all(
    wanted.flatMap((face) => {
      const name = nameOf(face.variable);
      return all
        .filter((one) => one.family === name && one.style === face.style && covers(one.range, points))
        .map(async (one) => {
          // Without one of the files the page is still complete: it falls back to the next typeface.
          const file = await dataUrl(one.address).catch(() => null);
          if (!file) return "";
          return `@font-face{font-family:"${face.family}";font-style:${one.style};font-weight:${one.weight};font-display:swap;src:url(${file}) format("woff2")${one.range ? `;unicode-range:${one.range}` : ""}}`;
        });
    }),
  );
  return rules.join("\n");
}

/** Diagrams are drawn with the names this site gives its typefaces. An exported file knows the real ones. */
export function withRealNames(html: string): string {
  let out = html;
  for (const { family, variable } of [literata, hanken]) {
    const name = nameOf(variable);
    if (name && name !== family) out = out.replaceAll(name, family);
  }
  return out;
}
