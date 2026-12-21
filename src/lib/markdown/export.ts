import { locale, rtl, t } from "@/i18n";
import type { ImageStore } from "@/lib/storage/images";
import type { PreviewTheme } from "@/lib/settings";
import { enhance } from "./enhance";
import { loadHighlighter, renderMarkdown, type RenderOptions } from "./engine";
import { sanitizeHtml } from "./sanitize";
import { documentCss, exportPageCss } from "./styles";

/** `[label]: attachment:id` */
const DEFINITION_RE = /^([ ]{0,3}\[[^\]\n]+\]:[ \t]*)<?attachment:([a-z0-9-]+)>?/gim;
/** `<img src="attachment:id">`, written by hand to give a picture a size. */
const HTML_SRC_RE = /(<img\b[^>]*?\ssrc\s*=\s*["']?)attachment:([a-z0-9-]+)/gi;
/** An image data URL used as the source of an inline image or in a reference definition. */
const EMBEDDED_RE = /(!\[[^\]\n]*\]\([ \t]*<?|^[ ]{0,3}\[[^\]\n]+\]:[ \t]*<?)(data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+)/gim;

// data-rendered stays: the stylesheet greys out and shrinks any formula without it.
const INTERNAL_ATTRIBUTES = ["data-line", "data-attachment", "data-lang"];

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** A file name that is safe on Windows, macOS and Linux. */
export function safeFileName(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "")
    .slice(0, 80);
  return cleaned || t("document");
}

/**
 * The finished HTML of a document: sanitised, code highlighted, maths as MathML, diagrams as
 * inline SVG and local images inlined, so the result depends on nothing outside itself.
 */
export async function renderDocumentHtml(source: string, options: RenderOptions, images: ImageStore): Promise<string> {
  let result = renderMarkdown(source, options);
  if (result.needsHighlighter) {
    await loadHighlighter().catch(() => undefined);
    result = renderMarkdown(source, options);
  }
  const root = document.createElement("div");
  root.innerHTML = sanitizeHtml(result.html);
  await enhance(root, { images, imageMode: "data", mathOutput: "mathml", mermaidTheme: "default", interactive: false });
  for (const el of root.querySelectorAll("*")) {
    for (const name of INTERNAL_ATTRIBUTES) el.removeAttribute(name);
  }
  return root.innerHTML;
}

/** Keep the raw English fragment, but retain language and reading direction when pasting a localized one. */
export function clipboardHtml(bodyHtml: string): string {
  if (locale() === "en") return bodyHtml;
  return `<div lang="${escapeHtml(locale())}" dir="${rtl() ? "rtl" : "ltr"}">${bodyHtml}</div>`;
}

export function buildStandaloneHtml(title: string, bodyHtml: string, theme: PreviewTheme): string {
  return `<!DOCTYPE html>
<html lang="${escapeHtml(locale())}" dir="${rtl() ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="MarkdownPad">
<title>${escapeHtml(title)}</title>
<style>${exportPageCss}${documentCss}</style>
</head>
<body>
<article class="md-body md-theme-${theme}">
${bodyHtml}
</article>
</body>
</html>
`;
}

/**
 * Markdown for download. Locally stored images become reference-style links with the image data
 * collected at the end of the file, which keeps the text readable and the file self-contained.
 */
export async function exportMarkdown(source: string, images: ImageStore): Promise<string> {
  const ids = new Set<string>();
  const body = source.replace(/(!\[[^\]]*\])\(\s*<?attachment:([a-z0-9-]+)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/gi, (_all, label: string, id: string) => {
    ids.add(id);
    return `${label}[image-${id}]`;
  });
  // Reference definitions that already point at a stored image get the data in place.
  const defined = new Set<string>();
  for (const match of body.matchAll(DEFINITION_RE)) defined.add(match[2]);
  for (const match of body.matchAll(HTML_SRC_RE)) defined.add(match[2]);
  if (ids.size === 0 && defined.size === 0) return source;
  const urls = new Map<string, string>();
  for (const id of new Set([...ids, ...defined])) {
    const url = await images.dataUrl(id).catch(() => null);
    if (url) urls.set(id, url);
  }
  const withData = body
    .replace(DEFINITION_RE, (all, label: string, id: string) => (urls.has(id) ? `${label}${urls.get(id)}` : all))
    .replace(HTML_SRC_RE, (all, lead: string, id: string) => (urls.has(id) ? `${lead}${urls.get(id)}` : all));
  const definitions = [...ids].filter((id) => urls.has(id)).map((id) => `[image-${id}]: ${urls.get(id)}`);
  return definitions.length > 0 ? `${withData.replace(/\s+$/, "")}\n\n${definitions.join("\n")}\n` : withData;
}

/**
 * The reverse of `exportMarkdown`: pictures embedded in an opened file as data URLs are moved
 * into the image store, so the source stays readable instead of filling with base64.
 */
export async function importMarkdown(source: string, images: ImageStore): Promise<string> {
  const found = [...source.matchAll(EMBEDDED_RE)];
  if (found.length === 0) return source;
  const ids = new Map<string, string>();
  for (const match of found) {
    const url = match[2];
    if (ids.has(url)) continue;
    try {
      const blob = await (await fetch(url)).blob();
      ids.set(url, await images.add(blob, "image"));
    } catch {
      // Leave anything that cannot be decoded exactly as it was.
    }
  }
  return source.replace(EMBEDDED_RE, (all, lead: string, url: string) => (ids.has(url) ? `${lead}attachment:${ids.get(url)}` : all));
}

export function downloadText(fileName: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Opens the browser's print dialog for a standalone HTML document, from a hidden frame, so only
 * the document is printed and none of the app around it. "Save as PDF" is a printer there.
 */
export function printHtml(html: string, title: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.title = t("Print preview");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none";
    const timeout = setTimeout(() => {
      frame.remove();
      reject(new Error("The print preview did not load"));
    }, 15_000);
    frame.addEventListener("load", () => {
      clearTimeout(timeout);
      const win = frame.contentWindow;
      const doc = frame.contentDocument;
      if (!win || !doc) {
        frame.remove();
        reject(new Error("The print preview is not available"));
        return;
      }
      const ready = Promise.all([...doc.images].map((img) => img.decode().catch(() => undefined)));
      void ready.then(() => {
        // Browsers suggest the page title as the PDF file name.
        const previousTitle = document.title;
        // The suggested filename belongs to the document, even if it matches a UI label.
        document.documentElement.setAttribute("data-print-title", "");
        document.title = title;
        const cleanup = () => {
          document.title = previousTitle;
          document.documentElement.removeAttribute("data-print-title");
          setTimeout(() => frame.remove(), 1000);
        };
        win.addEventListener("afterprint", cleanup, { once: true });
        try {
          win.focus();
          win.print();
          resolve();
        } catch (error) {
          cleanup();
          reject(error instanceof Error ? error : new Error("Printing failed"));
        }
      });
    });
    frame.srcdoc = html;
    document.body.append(frame);
  });
}

export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // Fall through to the older API, which works without clipboard permission.
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
  document.body.append(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  if (!ok) throw new Error("The browser blocked access to the clipboard");
}

/** Puts formatted content on the clipboard, with a plain-text alternative. */
export async function copyRich(html: string, plain: string): Promise<void> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([plain], { type: "text/plain" }),
        }),
      ]);
      return;
    } catch {
      // Fall through to copying a selection.
    }
  }
  const holder = document.createElement("div");
  holder.contentEditable = "true";
  holder.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;background:#fff;color:#000";
  holder.innerHTML = html;
  document.body.append(holder);
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(holder);
  selection?.removeAllRanges();
  selection?.addRange(range);
  const ok = document.execCommand("copy");
  selection?.removeAllRanges();
  holder.remove();
  if (!ok) throw new Error("The browser blocked access to the clipboard");
}

const HIGHLIGHT_COLOURS: [string[], string][] = [
  [["hljs-comment", "hljs-quote", "hljs-meta"], "#59636e"],
  [["hljs-keyword", "hljs-selector-tag", "hljs-literal", "hljs-doctag", "hljs-type"], "#cf222e"],
  [["hljs-string", "hljs-regexp", "hljs-symbol", "hljs-char"], "#0a3069"],
  [["hljs-number", "hljs-variable", "hljs-template-variable", "hljs-link"], "#0550ae"],
  [["hljs-title", "hljs-section", "hljs-selector-id", "hljs-selector-class"], "#6639ba"],
  [["hljs-attr", "hljs-attribute", "hljs-property", "hljs-params"], "#0550ae"],
  [["hljs-built_in", "hljs-bullet", "hljs-subst"], "#953800"],
  [["hljs-name", "hljs-tag"], "#116329"],
];

const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/**
 * Email clients and word processors ignore stylesheets, so for "copy as rich text" the styling
 * that matters (tables, code, quotes) is written onto the elements themselves.
 */
export function inlineStylesForClipboard(bodyHtml: string): { html: string; text: string } {
  const root = document.createElement("div");
  root.innerHTML = bodyHtml;
  const style = (selector: string, css: string) => {
    for (const el of root.querySelectorAll<HTMLElement>(selector)) el.setAttribute("style", css);
  };
  style("table", "border-collapse:collapse;margin:0 0 16px");
  for (const cell of root.querySelectorAll<HTMLElement>("th, td")) {
    const align = cell.style.textAlign;
    cell.setAttribute("style", `border:1px solid #d1d9e0;padding:6px 12px;text-align:${align || (rtl() ? "right" : "left")}${cell.tagName === "TH" ? ";background:#f6f8fa;font-weight:600" : ""}`);
  }
  style("pre", `direction:ltr;text-align:left;background:#f6f8fa;border:1px solid #e3e8ee;border-radius:6px;padding:12px 14px;font-family:${MONO};font-size:13px;line-height:1.5;white-space:pre-wrap`);
  style(":not(pre) > code", `background:#eff1f3;border-radius:4px;padding:1px 5px;font-family:${MONO};font-size:0.9em`);
  style("pre code", `font-family:${MONO}`);
  style("blockquote", "margin:0 0 16px;padding-inline-start:14px;border-inline-start:4px solid #d1d9e0;color:#59636e");
  style("img", "max-width:100%;height:auto");
  style("a", "color:#0969da");
  style("hr", "border:0;border-top:2px solid #d1d9e0;margin:24px 0");
  for (const [classes, colour] of HIGHLIGHT_COLOURS) {
    style(classes.map((c) => `.${c}`).join(","), `color:${colour}`);
  }
  for (const box of root.querySelectorAll<HTMLInputElement>("input[type=checkbox]")) {
    box.replaceWith(document.createTextNode(box.checked ? "☑ " : "☐ "));
  }
  for (const list of root.querySelectorAll<HTMLElement>("ul.contains-task-list")) list.setAttribute("style", "list-style:none;padding-inline-start:8px");
  for (const el of root.querySelectorAll("[class]")) el.removeAttribute("class");

  // innerText needs the element to be laid out to produce line breaks.
  root.style.cssText = "position:fixed;left:-9999px;top:0;width:800px;opacity:0";
  document.body.append(root);
  const text = root.innerText;
  root.remove();
  root.removeAttribute("style");
  const html = `<div lang="${escapeHtml(locale())}" dir="${rtl() ? "rtl" : "ltr"}" style="font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1f2328">${root.innerHTML}</div>`;
  return { html, text };
}
