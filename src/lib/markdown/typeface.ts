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

const bare = (name: string): string => name.trim().replace(/^["']|["']$/g, "");
/** The first name of a font stack. */
const leading = (stack: string): string => bare(stack.split(",")[0]);
/** The name this site gives a typeface. The build may have changed it. */
const nameOf = (variable: string): string => leading(getComputedStyle(document.documentElement).getPropertyValue(variable));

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

/** Every rule of this site, with the stylesheet it stands in. */
function* rulesHere(): Generator<{ rule: CSSRule; sheet: CSSStyleSheet }> {
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) yield { rule, sheet };
    } catch {
      // A stylesheet that belongs to a browser extension keeps its rules to itself.
    }
  }
}

type Known = { family: string; style: string; weight: string; range: string; address: string };

/** Every @font-face rule of this site, with the address its file is at. */
function faces(): Known[] {
  const found: Known[] = [];
  for (const { rule, sheet } of rulesHere()) {
    if (!(rule instanceof CSSFontFaceRule)) continue;
    const get = (name: string) => rule.style.getPropertyValue(name);
    const file = /url\((["']?)([^"')]+)\1\)/.exec(get("src"))?.[2];
    if (!file) continue;
    found.push({
      family: bare(get("font-family")),
      style: get("font-style") || "normal",
      weight: get("font-weight").replace("normal", "400").replace("bold", "700") || "400",
      range: get("unicode-range"),
      address: new URL(file, sheet.href ?? document.baseURI).href,
    });
  }
  return found;
}

/** An @font-face rule with its file inside. Without the file a page is still complete: it falls back to the next typeface. */
async function carried({ style, weight, range, address }: Known, family: string): Promise<string> {
  const file = await dataUrl(address).catch(() => null);
  return file ? `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};font-display:swap;src:url(${file}) format("woff2")${range ? `;unicode-range:${range}` : ""}}` : "";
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
  const all = faces();
  const rules = await Promise.all(
    wanted.flatMap((face) => {
      const name = nameOf(face.variable);
      return all.filter((one) => one.family === name && one.style === face.style && covers(one.range, points)).map((one) => carried(one, face.family));
    }),
  );
  return rules.join("\n");
}

/**
 * The stylesheet of the formulas, with the typefaces that these formulas use and no others. Which ones
 * that are depends on rules for size, weight and slant, so the browser is asked, in a corner nobody sees.
 */
export async function carriedFormulas(html: string): Promise<string> {
  if (!html.includes("katex-html")) return "";
  const page = document.createElement("template");
  page.innerHTML = html;
  const corner = document.createElement("div");
  corner.style.cssText = "position:fixed;left:-9999px;top:0;visibility:hidden";
  corner.append(...page.content.querySelectorAll(".katex-html"));
  for (const formula of corner.children) formula.classList.add("katex");
  document.body.append(corner);
  const used = new Map<string, Set<string>>();
  for (const element of corner.querySelectorAll("*")) {
    if (![...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE)) continue;
    const { fontFamily, fontStyle, fontWeight } = getComputedStyle(element);
    const family = leading(fontFamily);
    used.set(family, (used.get(family) ?? new Set<string>()).add(`${fontStyle} ${fontWeight}`));
  }
  corner.remove();

  const all = faces();
  const files = [...used].flatMap(([family, cuts]) => {
    const own = all.filter((one) => one.family === family);
    const exact = own.filter(({ style, weight }) => cuts.has(`${style} ${weight}`));
    // A cut that does not exist is made by the browser from one that does.
    return exact.length === cuts.size ? exact : own;
  });
  const rules: string[] = [];
  for (const { rule } of rulesHere()) if (rule instanceof CSSStyleRule && /^(?:\.katex|body\b)/.test(rule.selectorText) && /katex/i.test(rule.cssText)) rules.push(rule.cssText);
  return [...(await Promise.all(files.map((one) => carried(one, one.family)))), ...rules].join("\n");
}

/**
 * Without a connection, texts and exports still need their typefaces. The worker that keeps this app
 * sees only what is asked for after it has started. So the files in use are asked for once more, and
 * with them all that hold Latin letters, those of the formulas included.
 */
export async function keepTypefaces(): Promise<void> {
  const used = performance.getEntriesByType("resource").flatMap(({ name }) => (/\.woff2$/.test(name) ? [name] : []));
  const latin = new Set([0x61]);
  const ours = faces().flatMap(({ range, address }) => (covers(range, latin) ? [address] : []));
  await Promise.all([...new Set([...used, ...ours])].map((address) => fetch(address, { priority: "low" }).catch(() => undefined)));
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
