import { fileName, save, toast } from "@/kit";
import { Cell } from "@/lib/cell";
import { copyRich, copyText } from "@/lib/clipboard";
import { exportMarkdown } from "@/lib/markdown/pictures";
import { settingsStore } from "@/lib/settings";
import { type Doc, isOwn } from "@/lib/storage/doc-store";
import type { Loose } from "@/lib/zip";
import { desk } from "./desk";

/** Every way a document can leave the editor. */
export type Way = "markdown" | "html" | "slides" | "print" | "rich" | "source" | "plain";

/** The one that is being made right now. */
export const making = new Cell<Way | "all" | null>(null);

const options = () => {
  const { previewTheme, math, mermaid } = settingsStore.getSnapshot();
  return { theme: previewTheme, math, mermaid, images: desk.store.images };
};

class OutOfReach extends Error {}

/** What makes files out of a document. It comes with the first one that is wanted. */
const tools = () =>
  import("@/lib/markdown/export").catch(() => {
    throw new OutOfReach();
  });

const file = (content: string, type: string, name: string) => save(new Blob([content], { type: `${type};charset=utf-8` }), name);

const ways: Record<Way, (doc: Doc) => Promise<void>> = {
  markdown: async ({ title, content }) => file(await exportMarkdown(content, desk.store.images), "text/markdown", fileName(title, "md")),
  html: async ({ title, content }) => file(await (await tools()).standaloneHtml(title, content, options()), "text/html", fileName(title, "html")),
  slides: async ({ title, content }) => file(await (await tools()).slidesHtml(title, content, options()), "text/html", fileName(title, "slides.html")),
  print: async ({ title, content }) => {
    const { printDocument } = await tools();
    toast("Choose “Save as PDF” as the printer", { id: "print", description: "The document is laid out for paper, without the editor around it." });
    await printDocument(title, content, options());
  },
  rich: async ({ content }) => {
    await copyRich(tools().then(({ richText }) => richText(content, options())));
    toast.success("Copied as rich text", { id: "copied", description: "Paste it into an email or a document." });
  },
  source: async ({ content }) => {
    await copyText(tools().then(({ renderDocumentHtml }) => renderDocumentHtml(content, options())));
    toast.success("HTML copied", { id: "copied" });
  },
  plain: async ({ content }) => {
    await navigator.clipboard.writeText(content);
    toast.success("Markdown copied", { id: "copied" });
  },
};

/** What can be done when it goes wrong, for each kind of leaving. */
const advice = (way: Way | "all", error: unknown): string => {
  if (error instanceof OutOfReach) return "Check your connection and try again. Your text is still here.";
  if (way === "print") return "Printing failed";
  if (way === "rich" || way === "source" || way === "plain") return "The browser blocked access to the clipboard";
  return "Your text is still here. Try again, or export it as Markdown.";
};

async function attempt(way: Way | "all", work: () => Promise<void>): Promise<void> {
  if (making.get()) return;
  making.set(way);
  try {
    await work();
  } catch (error) {
    toast.error("That did not work", { description: advice(way, error) });
  } finally {
    making.set(null);
  }
}

export async function leave(way: Way, doc = desk.store.get(desk.store.getSnapshot().activeId)): Promise<void> {
  if (doc) await attempt(way, () => ways[way](doc));
}

/** A title or a folder as a part of a path. */
const plain = (name: string): string => fileName(name, "md").slice(0, -3);

/** Every document in one file, each as Markdown with its pictures inside, in the folder it is in. */
export const leaveAll = (): Promise<void> =>
  attempt("all", async () => {
    const { zip } = await import("@/lib/zip");
    const taken = new Set<string>();
    const files: Loose[] = [];
    for (const { title, content, folder, updatedAt } of desk.store.getSnapshot().docs.filter(isOwn)) {
      const path = [...(folder?.split("/").filter(Boolean) ?? []), title].map(plain).join("/");
      let name = `${path}.md`;
      for (let next = 2; taken.has(name.toLowerCase()); next++) name = `${path} ${next}.md`;
      taken.add(name.toLowerCase());
      files.push({ name, bytes: new TextEncoder().encode(await exportMarkdown(content, desk.store.images)), at: updatedAt });
    }
    // In Swedish, dates are written the way files are sorted.
    save(zip(files), fileName(`MarkdownPad ${new Date().toLocaleDateString("sv")}`, "zip"));
  });

/** The text as a file, for another Loadout app. */
export function asFile(): File[] {
  const doc = desk.store.get(desk.store.getSnapshot().activeId);
  return doc ? [new File([doc.content], fileName(doc.title, "md"), { type: "text/markdown" })] : [];
}
