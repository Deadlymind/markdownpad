import { t } from "@/i18n";
import { fileName, isWriting, toast } from "@/kit";
import { blockOf } from "@/lib/editor/blocks";
import { type Edit, type EditorState, insertBlock } from "@/lib/editor/commands";
import { broughtAlong, unpacked } from "@/lib/home-text";
import { importMarkdown } from "@/lib/markdown/pictures";
import { formatCount } from "@/lib/markdown/stats";
import { buildToc, findToc } from "@/lib/markdown/toc";
import { settingsStore } from "@/lib/settings";
import type { Doc } from "@/lib/storage/doc-store";
import type { Version } from "@/lib/storage/history";
import { MAX_IMAGE_BYTES } from "@/lib/storage/images";
import { textOf } from "@/lib/text-file";
import { deriveTitle } from "@/lib/title";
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
export function contents(state: EditorState): Edit | null {
  const headings = desk.page.headingsOf(state.value);
  if (!headings) {
    if (desk.page.missing.get()) toast.error("This part of the editor could not be loaded", { id: "toc", description: "Your text is safe. Check your connection, then load the editor again." });
    return null;
  }
  const toc = buildToc(headings);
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
  else if (kept) toast.success("Version kept", { id: "kept", description: "You find it under Versions. Give it a name there to keep it for good." });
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
  const safe = await history.keep(doc, "before").then(
    () => true,
    () => false,
  );
  const before = doc.content;
  /** Into this document, even if another one has been opened in the meantime. */
  const put = (text: string, then?: () => void) => {
    if (!store.get(doc.id)) return;
    if (active()?.id !== doc.id) openDocument(doc.id);
    withTyped(() => {
      writer.run(({ value }) => ({ from: 0, to: value.length, insert: text, selStart: 0, selEnd: 0 }));
      then?.();
    });
  };
  put(version.content, () =>
    toast.success("Version restored", {
      id: "restored",
      description: safe ? "The text from before is under Versions too." : "The text from before could not be kept. Undo brings it back.",
      action: { label: "Undo", onClick: () => put(before) },
    }),
  );
}

// Files ---------------------------------------------------------------------------------------

export const PICTURES = "image/*";
export const TEXTS = ".md,.markdown,.mdown,.mkd,.mdx,.txt,.text,.log,.html,.htm,.zip,text/markdown,text/plain,text/html";
const ENDING = /\.(?:md|markdown|mdown|mkd|mdx|txt|text|log|html?)$/i;
/** In an archive: what a system has put there for itself. */
const HIDDEN = /(?:^|\/)(?:\.|__MACOSX\/)/;
/** With a longer text than this, every key would be slow. */
const MAX_TEXT = 5 * 1024 * 1024;
/** Pictures inside a file weigh far more than its text. They are taken out while it is read. */
const MAX_FILE_BYTES = 200 * 1024 * 1024;

/** What HTML says, as Markdown, with its pictures stored. */
export async function fromHtml(html: string): Promise<string> {
  const { htmlToMarkdown } = await import("@/lib/markdown/html-to-markdown");
  return importMarkdown(await htmlToMarkdown(html), store.images);
}

/** What a file says, as Markdown, with its pictures stored. Null when it is no text. */
async function textIn(bytes: Uint8Array, name: string, type = ""): Promise<string | null> {
  const raw = textOf(bytes);
  if (raw === null) return null;
  const page = /\.html?$/i.test(name) || type === "text/html";
  return page ? `${await fromHtml(raw)}\n` : importMarkdown(raw, store.images);
}

/** A document is called like its file. When that is what the text calls itself, the title goes on following the text. */
function titleFor(name: string, content: string): string | undefined {
  const title = name.replace(ENDING, "");
  return title && fileName(deriveTitle(content), "md") !== `${title}.md` ? title : undefined;
}

type Opened = { made: Doc[]; known: number };

/** Opens every text in an archive. Its folders become folders here, and what is here already is not made twice. */
async function openArchive(bytes: Uint8Array<ArrayBuffer>): Promise<Opened | null> {
  const { contentsOf } = await import("@/lib/zip");
  const texts = contentsOf(bytes).filter(({ name, size }) => ENDING.test(name) && !HIDDEN.test(name) && size <= MAX_FILE_BYTES);
  if (texts.length === 0) return null;
  const here = new Set(store.getSnapshot().docs.map(({ content }) => content.trimEnd()));
  const opened: Opened = { made: [], known: 0 };
  // Whatever is made last stands at the top of the list, so the first one comes last.
  for (const { name, at, read } of texts.reverse()) {
    const content = await read()
      .then((inside) => textIn(inside, name))
      .catch(() => null);
    if (content === null || content.length > MAX_TEXT) toast.error(t("{name} could not be read", { name }), { id: "unread" });
    else if (here.has(content.trimEnd())) opened.known++;
    else {
      const path = name.split("/");
      const title = titleFor(path.pop() ?? "", content);
      opened.made.push(store.create({ title, content, folder: path.join("/"), at }, false));
    }
  }
  return opened;
}

async function openTexts(files: readonly File[]): Promise<void> {
  const { activeId } = store.getSnapshot();
  const made: Doc[] = [];
  let known = 0;
  let archives = 0;
  for (const file of files) {
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error("More than can be read at once");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const archive = bytes[0] === 0x50 && bytes[1] === 0x4b ? await openArchive(bytes).catch(() => null) : null;
      if (archive) {
        archives++;
        made.push(...archive.made);
        known += archive.known;
        continue;
      }
      const content = await textIn(bytes, file.name, file.type);
      if (content === null) toast.error(t("{name} is not a text file", { name: file.name }), { description: "Markdown, plain text and web pages can be opened, and pictures go into the text." });
      else if (content.length > MAX_TEXT) toast.error(t("{name} is larger than 5 MB", { name: file.name }));
      else made.push(store.create({ title: titleFor(file.name, content), content }));
    } catch {
      toast.error(t("{name} could not be read", { name: file.name }));
    }
  }
  const already = known > 0 ? formatCount(known, "{count} document was here already", "{count} documents were here already") : undefined;
  const last = made.at(-1);
  if (!last) {
    if (already) toast.success(already, { id: "opened" });
    return;
  }
  store.setActive(last.id);
  toWriting();
  const undo = () => {
    for (const { id } of made) {
      store.remove(id);
      void history.forget(id).catch(() => undefined);
    }
    if (activeId && store.get(activeId)) store.setActive(activeId);
  };
  toast.success(made.length === 1 ? "File opened" : formatCount(made.length, "{count} file opened", "{count} files opened"), {
    id: "opened",
    description: already,
    // An archive can hold far more than anyone expected.
    ...(archives > 0 ? { action: { label: "Undo", onClick: undo }, duration: 15_000 } : {}),
  });
}

/** Whether this browser can show a picture. Some phones store them in ways that few others can read. */
function canShow(file: Blob): Promise<boolean> {
  const address = URL.createObjectURL(file);
  return new Promise<boolean>((resolve) => {
    const picture = new Image();
    picture.onload = () => resolve(true);
    picture.onerror = () => resolve(false);
    picture.src = address;
  }).finally(() => URL.revokeObjectURL(address));
}

export async function embedPictures(files: readonly File[]): Promise<void> {
  const parts: string[] = [];
  for (const file of files) {
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error(t("{name} is larger than 20 MB", { name: file.name || t("Image") }));
      continue;
    }
    if (!(await canShow(file))) {
      toast.error(t("{name} cannot be shown here", { name: file.name || t("Image") }), { description: "The picture is damaged, or of a kind this browser cannot read. Save it as JPEG or PNG and try again." });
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
  const text = broughtAlong();
  if (text !== null) {
    const same = store.getSnapshot().docs.find(({ content }) => content === text);
    if (same) store.setActive(same.id);
    else if (text.trim()) store.create({ content: text });
    void store.flush().then((safe) => {
      if (safe) unpacked(text);
    });
  }
  const address = new URL(location.href);
  if (address.searchParams.get("sample") === "1") {
    await store.openSample();
    address.searchParams.delete("sample");
    window.history.replaceState(window.history.state, "", address);
  }
  const { docs, persistent } = store.getSnapshot();
  await store.images.collectGarbage(docs.map(({ content }) => content), () => history.contents()).catch(() => undefined);
  // Where the documents cannot be read, none of them is known to be gone.
  if (persistent) await history.sweep(new Set(docs.map(({ id }) => id))).catch(() => undefined);
}
