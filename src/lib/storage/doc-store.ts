import { locale, t } from "@/i18n";
import { SAMPLE_IMAGE, sampleImageSvg, sampleText } from "@/lib/markdown/sample";
import { deriveTitle } from "@/lib/title";
import { type Library, newId, openLibrary, type StoredDoc } from "./db";
import { ImageStore } from "./images";

export type Doc = StoredDoc;

export type DocState = {
  /** False until the documents have been read from the browser's storage. */
  ready: boolean;
  /** False when the browser refuses storage and documents only live in memory. */
  persistent: boolean;
  /** True while a change could not be written, for example because the device is full. */
  failing: boolean;
  /** Most recently opened or made first. */
  docs: readonly Doc[];
  activeId: string | null;
};

/** What one tab tells the others. */
type Word = { kind: "saved" | "removed"; id: string } | { kind: "cleared" };

const ACTIVE_KEY = "markdownpad:active-doc";
const SAVE_DELAY = 400;
/** Someone who types without a pause does not wait longer than this for the text to be safe. */
const SAVE_AT_LATEST = 5000;
const INITIAL: DocState = { ready: false, persistent: true, failing: false, docs: [], activeId: null };

const sorted = (docs: readonly Doc[]): Doc[] => [...docs].sort((a, b) => b.updatedAt - a.updatedAt);

/** Earlier versions of the app did not mark their built-in document. It counts only as long as nobody has touched it. */
const isOldSample = (doc: Doc): boolean => doc.sample === undefined && doc.autoTitle && doc.createdAt === doc.updatedAt && doc.content.startsWith("# Welcome to MarkdownPad\n");

/** Whether someone has written in it, so that it would be missed. */
export const isOwn = ({ sample, content }: Doc): boolean => !sample && content.trim() !== "";

/**
 * All documents, held in memory and written through to IndexedDB. React reads it with
 * `useSyncExternalStore`, so the store itself has no React in it.
 */
export class DocStore {
  private state: DocState = INITIAL;
  private readonly listeners = new Set<() => void>();
  private readonly db: Library = openLibrary();
  private readonly dirty = new Set<string>();
  /** When the first change was made, or tried in vain, that is not saved yet. */
  private since = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private starting: Promise<void> | null = null;
  private channel: BroadcastChannel | null = null;
  private listening = false;
  /** Told when another tab has changed a document that has unsaved changes here too. */
  private clash: (theirs: Doc) => void = () => undefined;
  readonly images = new ImageStore(this.db);

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getSnapshot = (): DocState => this.state;
  getServerSnapshot = (): DocState => INITIAL;

  private set(next: Partial<DocState>) {
    this.state = { ...this.state, ...next };
    for (const listener of this.listeners) listener();
  }

  /** Reads everything from storage. Safe to call more than once. */
  init(): Promise<void> {
    this.starting ??= this.start();
    return this.starting;
  }

  private async start(): Promise<void> {
    const docs = await this.read().catch(() => {
      this.db.giveUp();
      return this.read();
    });
    let activeId: string | null = null;
    try {
      activeId = localStorage.getItem(ACTIVE_KEY);
    } catch {
      // Storage can be blocked; the first document is opened instead.
    }
    if (!activeId || !docs.some((doc) => doc.id === activeId)) activeId = docs[0].id;
    this.set({ ready: true, persistent: this.db.persistent, docs, activeId });
    if (this.listening) return;
    this.listening = true;

    const flush = () => void this.flush();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
    if (this.db.persistent && "BroadcastChannel" in window) {
      this.channel = new BroadcastChannel("markdownpad");
      this.channel.onmessage = (event: MessageEvent<Word>) => void this.hear(event.data).catch(() => undefined);
    }
  }

  /** Every document there is. On a first visit that is the sample. */
  private async read(): Promise<Doc[]> {
    const docs = sorted(await this.db.all<Doc>("docs"));
    if (docs.length > 0) return docs.map((doc) => (isOldSample(doc) ? { ...doc, sample: true } : doc));
    const welcome = await this.makeSample();
    await this.db.put("docs", welcome);
    return [welcome];
  }

  /** Asks before the page goes while it holds a text that is kept nowhere else. */
  private readonly ask = (event: BeforeUnloadEvent): void => {
    if (this.state.docs.some(isOwn)) event.preventDefault();
  };
  private guard(on: boolean): void {
    // Only while it is needed. A page that listens for this is not kept for the way back.
    if (on) window.addEventListener("beforeunload", this.ask);
    else window.removeEventListener("beforeunload", this.ask);
  }

  private tell(word: Word): void {
    this.channel?.postMessage(word);
  }

  /** Another tab has saved, removed or cleared something. */
  private async hear(word: Word): Promise<void> {
    if (word.kind === "cleared") {
      this.guard(false);
      location.reload();
      return;
    }
    if (word.kind === "removed") {
      this.dirty.delete(word.id);
      if (this.get(word.id)) this.drop(word.id);
      return;
    }
    const theirs = await this.db.get<Doc>("docs", word.id);
    if (!theirs) return;
    if (this.dirty.has(word.id)) {
      this.clash(theirs);
      return;
    }
    const known = this.get(word.id);
    this.set({ docs: known ? this.state.docs.map((doc) => (doc.id === theirs.id ? theirs : doc)) : [theirs, ...this.state.docs] });
  }

  onClash(tell: (theirs: Doc) => void): void {
    this.clash = tell;
  }

  private async keepSamplePicture(): Promise<void> {
    if (!(await this.images.has(SAMPLE_IMAGE))) await this.images.add(new Blob([sampleImageSvg], { type: "image/svg+xml" }), "committee.svg", SAMPLE_IMAGE);
  }

  private async makeSample(): Promise<Doc> {
    await this.keepSamplePicture();
    const content = sampleText();
    const now = Date.now();
    return { id: newId(), title: deriveTitle(content), content, sample: true, autoTitle: true, createdAt: now, updatedAt: now };
  }

  /** Puts the untouched sample, and titles made by the app, into the language of the page. That is not an edit. */
  async refreshLanguage(): Promise<void> {
    const language = locale();
    if (this.state.docs.some((doc) => doc.sample)) await this.keepSamplePicture().catch(() => undefined);
    if (language !== locale()) return;
    let changed = false;
    const docs = this.state.docs.map((doc) => {
      if (!doc.autoTitle) return doc;
      const content = doc.sample ? sampleText() : doc.content;
      const title = deriveTitle(content);
      if (content === doc.content && title === doc.title) return doc;
      changed = true;
      return { ...doc, title, content };
    });
    if (changed) this.set({ docs });
  }

  get(id: string | null): Doc | undefined {
    return this.state.docs.find((doc) => doc.id === id);
  }

  setActive(id: string): void {
    if (!this.get(id) || this.state.activeId === id) return;
    this.set({ activeId: id });
    try {
      localStorage.setItem(ACTIVE_KEY, id);
    } catch {
      // Not being able to remember the open document is harmless.
    }
  }

  private schedule(id: string): void {
    if (this.dirty.size === 0) this.since = Date.now();
    this.dirty.add(id);
    // Where nothing can be kept, the question stands from the first letter on, and stays.
    if (!this.db.persistent) this.guard(true);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), Math.max(0, Math.min(SAVE_DELAY, this.since + SAVE_AT_LATEST - Date.now())));
  }

  /** Writes every pending change now. Returns whether all of it is safe. */
  async flush(): Promise<boolean> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const docs = [...this.dirty].flatMap((id) => this.get(id) ?? []);
    this.dirty.clear();
    let failing = false;
    try {
      // In one go: a page that is closing has no time for a second one.
      await this.db.put("docs", ...docs);
      for (const { id } of docs) this.tell({ kind: "saved", id });
    } catch {
      failing = true;
      this.since = Date.now();
      for (const { id } of docs) this.dirty.add(id);
    }
    if (this.db.persistent) this.guard(failing);
    if (failing !== this.state.failing) this.set({ failing });
    return !failing;
  }

  private insert(doc: Doc, activate: boolean): void {
    this.set({ docs: [doc, ...this.state.docs.filter(({ id }) => id !== doc.id)] });
    if (activate) this.setActive(doc.id);
    this.schedule(doc.id);
  }

  private change(id: string, change: (doc: Doc) => Doc): void {
    const doc = this.get(id);
    if (!doc) return;
    const next = change(doc);
    // The order is left alone while typing, so that the list does not jump around.
    this.set({ docs: this.state.docs.map((one) => (one.id === id ? next : one)) });
    this.schedule(id);
  }

  /** Makes a document and opens it. One that comes from a file can be older than this moment, but not younger. */
  create(init: { title?: string; content?: string; folder?: string; at?: number } = {}, activate = true): Doc {
    const now = Date.now();
    const at = Math.min(init.at ?? now, now);
    const content = init.content ?? "";
    const doc: Doc = { id: newId(), title: init.title ?? deriveTitle(content), autoTitle: init.title === undefined, sample: false, content, createdAt: at, updatedAt: at };
    if (init.folder) doc.folder = init.folder;
    this.insert(doc, activate);
    return doc;
  }

  /** Opens the sample, making it again if it was deleted or written in. */
  async openSample(): Promise<void> {
    const existing = this.state.docs.find((doc) => doc.sample);
    if (existing) this.setActive(existing.id);
    else this.insert(await this.makeSample(), true);
  }

  setContent(id: string, content: string): void {
    if (this.get(id)?.content === content) return;
    this.change(id, (doc) => ({ ...doc, sample: false, content, title: doc.autoTitle ? deriveTitle(content) : doc.title, updatedAt: Date.now() }));
  }

  /** An empty name lets the title follow the first heading again. */
  rename(id: string, title: string): void {
    const name = title.trim().slice(0, 120);
    this.change(id, (doc) => ({ ...doc, sample: false, title: name || deriveTitle(doc.content), autoTitle: !name, updatedAt: Date.now() }));
  }

  /** Puts a document into a folder, or with no name back among the others. */
  move(id: string, folder?: string): void {
    const name = folder?.trim().slice(0, 60);
    this.change(id, (doc) => {
      const next = { ...doc, sample: false };
      if (name) next.folder = name;
      else delete next.folder;
      return next;
    });
  }

  renameFolder(folder: string, name?: string): void {
    for (const doc of this.state.docs) if (doc.folder === folder) this.move(doc.id, name);
  }

  duplicate(id: string): Doc | undefined {
    const doc = this.get(id);
    if (!doc) return undefined;
    const now = Date.now();
    const copy: Doc = { ...doc, id: newId(), title: t("{title} (copy)", { title: doc.title }), sample: false, autoTitle: false, createdAt: now, updatedAt: now };
    this.insert(copy, true);
    return copy;
  }

  /** Takes a document off the list. Something is always open, if only an empty page. */
  private drop(id: string): void {
    const at = this.state.docs.findIndex((doc) => doc.id === id);
    let docs = this.state.docs.filter((doc) => doc.id !== id);
    if (docs.length === 0) {
      const now = Date.now();
      const blank: Doc = { id: newId(), title: t("Untitled"), autoTitle: true, sample: false, content: "", createdAt: now, updatedAt: now };
      docs = [blank];
      this.schedule(blank.id);
    }
    if (this.state.activeId !== id) this.set({ docs });
    else {
      const next = docs[Math.min(Math.max(at, 0), docs.length - 1)];
      this.set({ docs, activeId: null });
      this.setActive(next.id);
    }
  }

  /** Deletes a document and returns it, so that this can be undone. */
  remove(id: string): Doc | undefined {
    const doc = this.get(id);
    if (!doc) return undefined;
    this.dirty.delete(id);
    void this.db
      .delete("docs", id)
      .then(() => this.tell({ kind: "removed", id }))
      .catch(() => undefined);
    this.drop(id);
    return doc;
  }

  restore(doc: Doc): void {
    this.insert(doc, true);
  }

  /** How many documents this browser holds, without opening any of them. */
  async count(): Promise<number> {
    return (await this.db.all<Doc>("docs")).length;
  }

  /** Every document and every picture, for good. The next visit starts with the sample. */
  async clear(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.dirty.clear();
    this.guard(false);
    await this.db.clear("docs");
    await this.db.clear("images");
    this.starting = null;
    this.set(INITIAL);
    // Opened only for this one word when the editor is not on the page.
    const channel = this.channel ?? ("BroadcastChannel" in window ? new BroadcastChannel("markdownpad") : null);
    channel?.postMessage({ kind: "cleared" } satisfies Word);
  }
}

let instance: DocStore | null = null;

export function getDocStore(): DocStore {
  instance ??= new DocStore();
  return instance;
}
