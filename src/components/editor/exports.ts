import { fileName, save, toast } from "@/kit";
import { Cell } from "@/lib/cell";
import { copyRich, exportMarkdown, renderDocumentHtml, richText, slidesHtml, standaloneHtml, printHtml } from "@/lib/markdown/export";
import { settingsStore } from "@/lib/settings";
import type { Doc } from "@/lib/storage/doc-store";
import { desk } from "./desk";

/** Every way a document can leave the editor. */
export type Way = "markdown" | "html" | "slides" | "print" | "rich" | "source" | "plain";

/** The one that is being made right now. */
export const making = new Cell<Way | null>(null);

const options = () => {
  const { previewTheme, math, mermaid } = settingsStore.getSnapshot();
  return { theme: previewTheme, math, mermaid, images: desk.store.images };
};

const file = (content: string, type: string, name: string) => save(new Blob([content], { type: `${type};charset=utf-8` }), name);

const ways: Record<Way, (doc: Doc) => Promise<void>> = {
  markdown: async ({ title, content }) => file(await exportMarkdown(content, desk.store.images), "text/markdown", fileName(title, "md")),
  html: async ({ title, content }) => file(await standaloneHtml(title, content, options()), "text/html", fileName(title, "html")),
  slides: async ({ title, content }) => file(await slidesHtml(title, content, options()), "text/html", fileName(title, "slides.html")),
  print: async ({ title, content }) => {
    const html = await standaloneHtml(title, content, options());
    toast("Choose “Save as PDF” as the printer", { id: "print", description: "The document is laid out for paper, without the editor around it." });
    await printHtml(html, title);
  },
  rich: async ({ content }) => {
    const { html, text } = await richText(content, options());
    await copyRich(html, text);
    toast.success("Copied as rich text", { id: "copied", description: "Paste it into an email or a document." });
  },
  source: async ({ content }) => {
    await navigator.clipboard.writeText(await renderDocumentHtml(content, options()));
    toast.success("HTML copied", { id: "copied" });
  },
  plain: async ({ content }) => {
    await navigator.clipboard.writeText(content);
    toast.success("Markdown copied", { id: "copied" });
  },
};

/** What can be done when it goes wrong, for each kind of leaving. */
const advice = (way: Way): string => {
  if (way === "print") return "Printing failed";
  if (way === "rich" || way === "source" || way === "plain") return "The browser blocked access to the clipboard";
  return "Your text is still here. Try again, or export it as Markdown.";
};

export async function leave(way: Way, doc = desk.store.get(desk.store.getSnapshot().activeId)): Promise<void> {
  if (!doc || making.get()) return;
  making.set(way);
  try {
    await ways[way](doc);
  } catch {
    toast.error("That did not work", { description: advice(way) });
  } finally {
    making.set(null);
  }
}

/** The text as a file, for another Loadout app. */
export function asFile(): File[] {
  const doc = desk.store.get(desk.store.getSnapshot().activeId);
  return doc ? [new File([doc.content], fileName(doc.title, "md"), { type: "text/markdown" })] : [];
}
