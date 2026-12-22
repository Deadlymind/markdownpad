import { type ImageStore, picturesIn } from "@/lib/storage/images";

/** Pictures are kept in this browser, and the text only refers to them. A file that travels carries them inside. */

/** `![label](attachment:id "title")` */
const INLINE_RE = /(!\[[^\]]*\])\(\s*<?attachment:([a-z0-9-]+)>?(?:\s+("[^"]*"|'[^']*'))?\s*\)/gi;
/** `[label]: attachment:id` */
const DEFINITION_RE = /^([ ]{0,3}\[[^\]\n]+\]:[ \t]*)<?attachment:([a-z0-9-]+)>?/gim;
/** `<img src="attachment:id">`, written by hand to give a picture a size. */
const HTML_SRC_RE = /(<img\b[^>]*?\ssrc\s*=\s*["']?)attachment:([a-z0-9-]+)/gi;
/** An image data URL used as the source of an inline image or in a reference definition. */
const EMBEDDED_RE = /(!\[[^\]\n]*\]\([ \t]*<?|^[ ]{0,3}\[[^\]\n]+\]:[ \t]*<?)(data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+)/gim;
/** The name `exportMarkdown` gives a picture, with its old place in it. */
const NAMED_RE = /^\[image-([a-z0-9-]+?)(?:-\d+)?\]:/i;
/** Such a definition, once its picture is stored again. */
const RETURNED_RE = /^\[(image-[a-z0-9-]+)\]: attachment:([a-z0-9-]+)(?: ("[^"]*"|'[^']*'))?\n?/gim;

/**
 * Markdown for download. Locally stored images become reference-style links with the image data
 * collected at the end of the file, which keeps the text readable and the file self-contained.
 */
export async function exportMarkdown(source: string, images: Pick<ImageStore, "dataUrl">): Promise<string> {
  const urls = new Map<string, string>();
  for (const id of new Set(picturesIn(source))) {
    const url = await images.dataUrl(id).catch(() => null);
    if (url) urls.set(id, url);
  }
  if (urls.size === 0) return source;
  /** What will stand at the end, by the name it has there. */
  const definitions = new Map<string, string>();
  const body = source
    .replace(INLINE_RE, (all, label: string, id: string, title = "") => {
      const url = urls.get(id);
      if (!url) return all;
      const data = title ? `${url} ${title}` : url;
      let name = `image-${id}`;
      // The title belongs to the definition, so the same picture under another title needs one more.
      for (let next = 2; (definitions.get(name) ?? data) !== data; next++) name = `image-${id}-${next}`;
      definitions.set(name, data);
      return `${label}[${name}]`;
    })
    .replace(DEFINITION_RE, (all, label: string, id: string) => (urls.has(id) ? `${label}${urls.get(id)}` : all))
    .replace(HTML_SRC_RE, (all, lead: string, id: string) => (urls.has(id) ? `${lead}${urls.get(id)}` : all));
  if (definitions.size === 0) return body;
  return `${body.trimEnd()}\n\n${[...definitions].map(([name, data]) => `[${name}]: ${data}`).join("\n")}\n`;
}

/** Stores a picture. One that has been here before gets its old place back, so that the text around it is the same again. */
async function put(url: string, old: string | undefined, images: Pick<ImageStore, "add" | "dataUrl">): Promise<string> {
  const there = old ? await images.dataUrl(old) : null;
  if (old && there === url) return old;
  const blob = await (await fetch(url)).blob();
  return images.add(blob, "image", there === null ? old : undefined);
}

/**
 * The reverse of `exportMarkdown`: pictures embedded in an opened file as data URLs are moved
 * into the image store, so the source stays readable instead of filling with base64.
 */
export async function importMarkdown(source: string, images: Pick<ImageStore, "add" | "dataUrl">): Promise<string> {
  const ids = new Map<string, string>();
  for (const [, lead, url] of source.matchAll(EMBEDDED_RE)) {
    if (ids.has(url)) continue;
    try {
      ids.set(url, await put(url, NAMED_RE.exec(lead)?.[1], images));
    } catch {
      // Leave anything that cannot be decoded exactly as it was.
    }
  }
  if (ids.size === 0) return source;
  let text = source.replace(EMBEDDED_RE, (all, lead: string, url: string) => (ids.has(url) ? `${lead}attachment:${ids.get(url)}` : all));
  let returned = false;
  for (const [definition, name, id, title] of text.matchAll(RETURNED_RE)) {
    const inline = text.replaceAll(`][${name}]`, () => `](attachment:${id}${title ? ` ${title}` : ""})`);
    const rest = inline.replace(definition, "");
    // Someone may have used the name in another way since. Then its definition stays.
    const needed = rest.includes(`[${name}]`);
    text = needed ? inline : rest;
    returned ||= !needed;
  }
  return returned ? `${text.trimEnd()}\n` : text;
}
