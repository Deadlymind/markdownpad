import { t } from "@/i18n";
import { isWriting, toast } from "@/kit";
import { blockOf } from "@/lib/editor/blocks";
import { type Edit, type EditorState, insertBlock } from "@/lib/editor/commands";
import { takeText } from "@/lib/handover";
import { renderMarkdown } from "@/lib/markdown/engine";
import { importMarkdown } from "@/lib/markdown/export";
import { htmlToMarkdown } from "@/lib/markdown/html-to-markdown";
import { formatCount } from "@/lib/markdown/stats";
import { buildToc, findToc } from "@/lib/markdown/toc";
import { settingsStore } from "@/lib/settings";
import type { Doc } from "@/lib/storage/doc-store";
import type { Version } from "@/lib/storage/history";
import { MAX_IMAGE_BYTES } from "@/lib/storage/images";
import { textOf } from "@/lib/text-file";
import { closeDrawer, desk, setView, typedShows, withTyped } from "./desk";

/** What can be done with documents, files and versions. The menus, the drawer and the keyboard all call these. */

const { store, history, writer } = desk;
const active = (): Doc | undefined => store.get(store.getSnapshot().activeId);

// The text ------------------------------------------------------------------------------------

/** Runs a command on the text, unless someone is writing in another field. */
export function write(command: (state: EditorState) => Edit | null): void {
  const at = document.activeElement;
  if (isWriting(at) && !(at instanceof HTMLTextAreaElement && at.dataset.document !== undefined)) return;
  if (typedShows()) writer.run(command);
}

/** Puts a table of contents at the caret, or brings the one that is there up to date. */
export function contents(state: EditorState): Edit {
  const { math, mermaid } = settingsStore.getSnapshot();
  const toc = buildToc(renderMarkdown(state.value, { math, mermaid }).headings);
  const there = findToc(state.value);
  if (!there) return insertBlock(state, toc);
  toast.success("Table of contents updated", { id: "toc" });
  return { from: there.from, to: there.to, insert: toc, selStart: there.from, selEnd: there.from };
}

export function insert(id: string): void {
  if (id === "image") {
    desk.pick.get().picture();
    return;
  }
  const make = id === "toc" ? contents : blockOf(id).make;
  if (make) withTyped(() => writer.run(make));
}

// Documents -----------------------------------------------------------------------------------

/** Someone who starts a document wants to write in it. */
function toWriting(): void {
  closeDrawer();
  desk.compared.set(null);
  const { viewMode } = settingsStore.getSnapshot();
  if (viewMode === "preview" || viewMode === "slides") setView("split");
  if (!matchMedia("(pointer: coarse)").matches) requestAnimationFrame(() => writer.focus());
}

export function newDocument(init: { title?: string; content?: string; folder?: string } = {}): Doc {
  const doc = store.create(init);
  toWriting();
  return doc;
}

export function openDocument(id: string): void {
  desk.compared.set(null);
  store.setActive(id);
  closeDrawer();
}

/** Fills an empty document with a beginning, which can be undone like anything else. */
export function fill(text: string): void {
  withTyped(() => writer.run(({ value }) => ({ from: 0, to: value.length, insert: text, selStart: 0, selEnd: 0 })));
}

export async function openSample(): Promise<void> {
  await store.openSample();
  closeDrawer();
}

export async function removeDocument(id: string): Promise<void> {
  const doc = store.remove(id);
  if (!doc) return;
  const versions = await history.forget(id).catch((): Version[] => []);
  toast(t("Deleted “{title}”", { title: doc.title }), {
    duration: 8000,
    action: {
      label: "Undo",
      onClick: () => {
        store.restore(doc);
        void history.put(versions).catch(() => undefined);
      },
    },
  });
}

export function renameDocument(id: string): void {
  const doc = store.get(id);
  if (!doc) return;
  desk.question.set({
    title: t("Rename"),
    label: t("Title"),
    value: doc.title,
    action: t("Rename"),
    note: t("Left empty, the title follows the first heading."),
    empty: true,
    answer: (title) => {
      if (title !== doc.title) store.rename(id, title);
    },
  });
}

export const foldersOf = (docs: readonly Doc[]): string[] => [...new Set(docs.flatMap(({ folder }) => folder ?? []))].sort((a, b) => a.localeCompare(b));

export function moveDocument(id: string): void {
  const doc = store.get(id);
  if (!doc) return;
  desk.question.set({
    title: t("Move to a folder"),
    label: t("Folder"),
    value: doc.folder ?? "",
    action: t("Move"),
    note: t("A new name makes a new folder. Left empty, the document stands by itself."),
    known: foldersOf(store.getSnapshot().docs),
    empty: true,
    answer: (folder) => store.move(id, folder),
  });
}

export function renameFolder(folder: string): void {
  desk.question.set({ title: t("Rename the folder"), label: t("Folder"), value: folder, action: t("Rename"), answer: (name) => store.renameFolder(folder, name) });
}

/** Takes the folder away and leaves its documents. */
export function emptyFolder(folder: string): void {
  const inside = store.getSnapshot().docs.filter((doc) => doc.folder === folder).map(({ id }) => id);
  store.renameFolder(folder);
  toast(t("Removed the folder “{folder}”. Its documents are still here.", { folder }), {
    duration: 8000,
    action: {
      label: "Undo",
      onClick: () => {
        for (const id of inside) store.move(id, folder);
      },
    },
  });
}

// Versions ------------------------------------------------------------------------------------

/** Ctrl+S. Everything is saved anyway, so this keeps a version to come back to. */
export async function keepVersion(): Promise<void> {
  const doc = active();
  if (!doc) return;
  const safe = await store.flush();
  const kept = await history.keep(doc, "asked").catch(() => null);
  if (!safe || kept === null) toast.error("This version could not be kept", { id: "kept", description: "The browser has no room left, or blocks storage. Export your work to be safe." });
  else if (kept) toast.success("Version kept", { id: "kept", description: "Changes are saved by themselves. Under Versions you can go back to this point." });
  else toast.success("Saved in this browser", { id: "kept", description: "Nothing has changed since the last version." });
}

export function nameVersion(version: Version): void {
  desk.question.set({
    title: t("Name this version"),
    label: t("Name"),
    value: version.name ?? "",
    action: t("Save the name"),
    note: t("Versions with a name are kept for good."),
    empty: version.name !== undefined,
    answer: (name) => void history.rename(version, name).catch(() => toast.error("That did not work")),
  });
}

export async function removeVersion(version: Version): Promise<void> {
  if (desk.compared.get()?.id === version.id) desk.compared.set(null);
  try {
    await history.remove(version);
    toast("Version deleted", { duration: 8000, action: { label: "Undo", onClick: () => void history.put([version]).catch(() => undefined) } });
  } catch {
    toast.error("That did not work");
  }
}

/** Goes back to an earlier version. The text of now is kept as a version of its own first. */
export async function restoreVersion(version: Version): Promise<void> {
  const doc = active();
  if (!doc || doc.id !== version.doc) return;
  closeDrawer();
  await history.keep(doc, "before").catch(() => false);
  const before = doc.content;
  /** Into this document, even if another one has been opened in the meantime. */
  const put = (text: string) => {
    if (!store.get(doc.id)) return;
    if (active()?.id !== doc.id) openDocument(doc.id);
    withTyped(() => writer.run(({ value }) => ({ from: 0, to: value.length, insert: text, selStart: 0, selEnd: 0 })));
  };
  put(version.content);
  toast.success("Version restored", { id: "restored", description: "The text from before is under Versions too.", action: { label: "Undo", onClick: () => put(before) } });
}

// Files ---------------------------------------------------------------------------------------

export const PICTURES = "image/*";
export const TEXTS = ".md,.markdown,.mdown,.mkd,.mdx,.txt,.text,.log,.html,.htm,text/markdown,text/plain,text/html";
const ENDING = /\.(?:md|markdown|mdown|mkd|mdx|txt|text|log|html?)$/i;
const MAX_TEXT_BYTES = 5 * 1024 * 1024;

const isPage = (file: File) => /\.html?$/i.test(file.name) || file.type === "text/html";

async function openTexts(files: readonly File[]): Promise<void> {
  let opened = 0;
  for (const file of files) {
    if (file.size > MAX_TEXT_BYTES) {
      toast.error(t("{name} is larger than 5 MB", { name: file.name }));
      continue;
    }
    try {
      const raw = textOf(new Uint8Array(await file.arrayBuffer()));
      if (raw === null) {
        toast.error(t("{name} is not a text file", { name: file.name }), { description: "Markdown, plain text and web pages can be opened, and pictures go into the text." });
        continue;
      }
      const content = await importMarkdown(isPage(file) ? `${await htmlToMarkdown(raw)}\n` : raw, store.images);
      newDocument({ title: file.name.replace(ENDING, "") || t("Untitled"), content });
      opened++;
    } catch {
      toast.error(t("{name} could not be read", { name: file.name }));
    }
  }
  if (opened > 0) toast.success(opened === 1 ? "File opened" : formatCount(opened, "{count} file opened", "{count} files opened"), { id: "opened" });
}

export async function embedPictures(files: readonly File[]): Promise<void> {
  const parts: string[] = [];
  for (const file of files) {
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error(t("{name} is larger than 20 MB", { name: file.name || t("Image") }));
      continue;
    }
    try {
      const id = await store.images.add(file, file.name || "image");
      const alt = (file.name || t("image")).replace(/\.[a-z0-9]+$/i, "").replace(/[[\]]/g, "");
      parts.push(`![${alt}](attachment:${id})`);
    } catch {
      toast.error("The image could not be stored in this browser");
    }
  }
  if (parts.length === 0) return;
  const text = parts.join("\n\n");
  withTyped(() => writer.run(({ start, end }) => ({ from: start, to: end, insert: text, selStart: start + text.length, selEnd: start + text.length })));
  toast.success(parts.length === 1 ? "Image embedded" : formatCount(parts.length, "{count} image embedded", "{count} images embedded"), { id: "embedded", description: "Stored in this browser and included when you export." });
}

/** Files that were picked, dropped, pasted, shared or sent. */
export async function takeFiles(files: readonly File[]): Promise<void> {
  await store.init();
  const pictures = files.filter((file) => file.type.startsWith("image/"));
  const texts = files.filter((file) => !file.type.startsWith("image/"));
  if (texts.length > 0) await openTexts(texts);
  if (pictures.length > 0) await embedPictures(pictures);
}

// Arriving ------------------------------------------------------------------------------------

/** Opens what someone brought along from the home page, or asked for in the address. */
export async function arrive(): Promise<void> {
  await store.init();
  const text = takeText();
  if (text !== null && text.trim()) {
    const same = store.getSnapshot().docs.find(({ content }) => content === text);
    if (same) store.setActive(same.id);
    else store.create({ content: text });
  }
  const address = new URL(location.href);
  if (address.searchParams.get("sample") === "1") {
    await store.openSample();
    address.searchParams.delete("sample");
    window.history.replaceState(window.history.state, "", address);
  }
  // Pictures that nothing refers to any more. Only when the earlier versions could be asked, too.
  const texts = await history.contents().catch(() => null);
  if (texts) await store.images.collectGarbage([...store.getSnapshot().docs.map(({ content }) => content), ...texts]).catch(() => undefined);
}
