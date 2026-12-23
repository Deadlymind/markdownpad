import { t } from "@/i18n";
import { fitWide } from "./fit";

/** What a finished page has to know about paper and slides before it leaves: how small its widest things have to be there. */

/** How wide the text is on A4, the narrower of the two usual papers, without the margins that `exportPageCss` gives it. */
const PAPER = 657;
const SLIDE = 1280;

/** Loads a page into a frame that nobody sees, and waits until its letters and pictures are there. */
async function framed(html: string, width: number): Promise<HTMLIFrameElement> {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.title = t("Print preview");
  frame.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:900px;border:0;opacity:0;pointer-events:none;z-index:-1`;
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("The page did not load")), 15_000);
      frame.addEventListener("load", () => {
        clearTimeout(timeout);
        resolve();
      });
      frame.srcdoc = html;
      document.body.append(frame);
    });
    const page = frame.contentDocument;
    if (!page) throw new Error("The page is not available");
    // Typefaces are asked for when something is measured in them.
    if (page.body.offsetHeight >= 0) await page.fonts.ready;
    await Promise.all([...page.images].map((picture) => picture.decode().catch(() => undefined)));
    return frame;
  } catch (error) {
    frame.remove();
    throw error;
  }
}

/** Lays a page out as on paper, for as long as it takes to see what is too wide for it. */
function fitPaper(page: Document): void {
  const rules = [...page.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule): rule is CSSMediaRule => "media" in rule && (rule as CSSMediaRule).media.mediaText === "print");
  for (const { media } of rules) media.mediaText = "all";
  fitWide(page);
  for (const { media } of rules) media.mediaText = "print";
}

/** Writes the measures into the page itself, because in a file nobody takes them any more. */
async function fitted(html: string, width: number, fit: (page: Document) => void): Promise<string> {
  if (!/<table|md-math-block/.test(html)) return html;
  // The only script is the one that shows slides. It is put back as it was.
  const script = /<script>[\s\S]*<\/script>/.exec(html)?.[0] ?? "";
  const frame = await framed(html.replace(script, ""), width);
  const page = frame.contentDocument as Document;
  fit(page);
  const finished = page.querySelector("[style*='--wide']") ? `<!DOCTYPE html>\n${page.documentElement.outerHTML.replace("</body>", () => `${script}\n</body>`)}\n` : html;
  frame.remove();
  return finished;
}

export const readyForPaper = (html: string): Promise<string> => fitted(html, PAPER, fitPaper);
export const readyForSlides = (html: string): Promise<string> => fitted(html, SLIDE, fitWide);

/**
 * Opens the browser's print dialog for a page, from a hidden frame, so only the document is printed
 * and none of the app around it. "Save as PDF" is a printer there.
 */
export async function printPage(html: string, name: string): Promise<void> {
  const frame = await framed(html, PAPER);
  const page = frame.contentWindow;
  if (!page) {
    frame.remove();
    throw new Error("The print preview is not available");
  }
  fitPaper(page.document);
  // Browsers suggest the page title as the PDF file name.
  const { title } = document;
  // The suggested filename belongs to the document, even if it matches a UI label.
  document.documentElement.setAttribute("data-print-title", "");
  document.title = name;
  const cleanup = () => {
    document.title = title;
    document.documentElement.removeAttribute("data-print-title");
    setTimeout(() => frame.remove(), 1000);
  };
  page.addEventListener("afterprint", cleanup, { once: true });
  try {
    page.focus();
    page.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}
