import { Database, newId, type StoredDoc } from "./db";
import { ImageStore } from "./images";
import { locale, t } from "@/i18n";
import { SAMPLE_TITLE, sampleMarkdown, localizedSample } from "@/lib/markdown/sample";

export type Doc = StoredDoc;

export type DocState = {
  /** False until the documents have been read from the browser's storage. */
  ready: boolean;
  /** False when IndexedDB is unavailable and documents only live in memory. */
  persistent: boolean;
  /** Most recently edited first. */
  docs: Doc[];
  activeId: string | null;
};

const ACTIVE_KEY = "markdownpad:active-doc";
const SAVE_DELAY = 400;
const INITIAL: DocState = { ready: false, persistent: true, docs: [], activeId: null };

/** The first heading, or failing that the first line of text, as a document title. */
export function deriveTitle(content: string): string {
  const lines = content.split("\n", 40);
  let fallback = "";
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const heading = /^#{1,6}\s+(.+?)\s*#*$/.exec(line);
    const text = (heading ? heading[1] : line)
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[*_`~>#]/g, "")
      .trim();
    if (!text) continue;
    if (heading) return text.slice(0, 80);
    if (!fallback) fallback = text.slice(0, 80);
  }
  return fallback || t("Untitled");
}

function sortDocs(docs: Doc[]): Doc[] {
  return [...docs].sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * All documents, held in memory and written through to IndexedDB. React reads it with
 * `useSyncExternalStore`, so the store itself has no React in it.
 */
export class DocStore {
  private state: DocState = INITIAL;
  private listeners = new Set<() => void>();
  private db = new Database();
  private dirty = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private started = false;
  readonly images = new ImageStore(this.db);

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): DocState => this.state;
  getServerSnapshot = (): DocState => INITIAL;

  private set(next: Partial<DocState>) {
    this.state = { ...this.state, ...next };
    for (const listener of this.listeners) listener();
  }

  /** Reads everything from storage. Safe to call more than once. */
  async init(): Promise<void> {
    if (this.started) return;
    this.started = true;
    await this.db.init();
    let docs = sortDocs(await this.db.all<Doc>("docs")).map((doc) => {
      // Older versions did not mark the initial document. Only recognize the
      // unmodified original, never an imported, copied or renamed document.
      if (doc.sample === undefined && doc.autoTitle && doc.createdAt === doc.updatedAt &&
          doc.title === SAMPLE_TITLE && doc.content === sampleMarkdown) return { ...doc, sample: true };
      return doc;
    });
    if (docs.length === 0) {
      const welcome = await this.buildSample();
      await this.db.put("docs", welcome);
      docs = [welcome];
    }
    let activeId: string | null = null;
    try {
      activeId = localStorage.getItem(ACTIVE_KEY);
    } catch {
      // Storage can be blocked; the first document is opened instead.
    }
    if (!activeId || !docs.some((d) => d.id === activeId)) activeId = docs[0].id;
    this.set({ ready: true, persistent: this.db.persistent, docs, activeId });
    void this.images.collectGarbage(docs.map((d) => d.content)).catch(() => undefined);

    const flush = () => void this.flush();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
  }

  private async sampleData() {
    const sample = localizedSample();
    if (!(await this.images.has(sample.imageId))) {
      await this.images.add(new Blob([sample.svg], { type: "image/svg+xml" }), "notebook.svg", sample.imageId);
    }
    return { title: sample.title, content: sample.content };
  }

  private async buildSample(): Promise<Doc> {
    const data = await this.sampleData();
    const now = Date.now();
    return { id: newId(), ...data, sample: true, autoTitle: true, createdAt: now, updatedAt: now };
  }

  /** Refresh presentation only. A language switch is not a document edit. */
  async refreshLanguage() {
    const language = locale();
    const sample = this.state.docs.some((d) => d.sample) ? await this.sampleData() : null;
    if (language !== locale()) return;
    // Read the current state after the image write. Typing, deleting or
    // renaming while it was in flight takes precedence over this refresh.
    let changed = false;
    const docs = this.state.docs.map((doc) => {
      if (!doc.autoTitle) return doc;
      const content = doc.sample && sample ? sample.content : doc.content;
      const title = doc.sample && sample ? sample.title : deriveTitle(content);
      if (content === doc.content && title === doc.title) return doc;
      changed = true;
      return { ...doc, title, content };
    });
    if (changed) this.set({ docs });
  }

  get(id: string | null): Doc | undefined {
    return this.state.docs.find((d) => d.id === id);
  }

  setActive(id: string) {
    if (!this.get(id) || this.state.activeId === id) return;
    this.set({ activeId: id });
    try {
      localStorage.setItem(ACTIVE_KEY, id);
    } catch {
      // Not being able to remember the open document is harmless.
    }
  }

  private schedule(id: string) {
    this.dirty.add(id);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), SAVE_DELAY);
  }

  /** Writes every pending change now. */
  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const ids = [...this.dirty];
    this.dirty.clear();
    for (const id of ids) {
      const doc = this.get(id);
      if (doc) await this.db.put("docs", doc).catch(() => this.dirty.add(id));
    }
  }

  private insert(doc: Doc, activate: boolean) {
    this.set({ docs: sortDocs([doc, ...this.state.docs.filter((d) => d.id !== doc.id)]) });
    if (activate) this.setActive(doc.id);
    this.schedule(doc.id);
  }

  create(init: { title?: string; content?: string } = {}): Doc {
    const now = Date.now();
    const content = init.content ?? "";
    const doc: Doc = {
      id: newId(),
      title: init.title ?? deriveTitle(content),
      autoTitle: init.title === undefined,
      sample: false,
      content,
      createdAt: now,
      updatedAt: now,
    };
    this.insert(doc, true);
    return doc;
  }

  async createSample(): Promise<Doc> {
    const doc = await this.buildSample();
    this.insert(doc, true);
    await this.refreshLanguage();
    return this.get(doc.id) ?? doc;
  }

  /** Opens the sample document, creating it again if it was deleted or edited. */
  async openSample(): Promise<void> {
    const existing = this.state.docs.find((d) => d.sample);
    if (existing) this.setActive(existing.id);
    else await this.createSample();
  }

  setContent(id: string, content: string) {
    const doc = this.get(id);
    if (!doc || doc.content === content) return;
    const next: Doc = {
      ...doc,
      sample: false,
      content,
      title: doc.autoTitle ? deriveTitle(content) : doc.title,
      updatedAt: Date.now(),
    };
    // The order is left alone while typing so the list does not jump around under the cursor.
    this.set({ docs: this.state.docs.map((d) => (d.id === id ? next : d)) });
    this.schedule(id);
  }

  rename(id: string, title: string) {
    const doc = this.get(id);
    if (!doc) return;
    const trimmed = title.trim();
    const next: Doc = trimmed
      ? { ...doc, title: trimmed.slice(0, 120), autoTitle: false, updatedAt: Date.now() }
      : { ...doc, title: deriveTitle(doc.content), autoTitle: true, updatedAt: Date.now() };
    this.set({ docs: this.state.docs.map((d) => (d.id === id ? { ...next, sample: false } : d)) });
    this.schedule(id);
  }

  duplicate(id: string): Doc | undefined {
    const doc = this.get(id);
    if (!doc) return undefined;
    const now = Date.now();
    const copy: Doc = { ...doc, id: newId(), title: t("{title} (copy)", { title: doc.title }), sample: false, autoTitle: false, createdAt: now, updatedAt: now };
    this.insert(copy, true);
    return copy;
  }

  /** Deletes a document and returns it, so the caller can offer an undo. */
  remove(id: string): Doc | undefined {
    const doc = this.get(id);
    if (!doc) return undefined;
    this.dirty.delete(id);
    let docs = this.state.docs.filter((d) => d.id !== id);
    void this.db.delete("docs", id).catch(() => undefined);
    if (docs.length === 0) {
      const now = Date.now();
      const blank: Doc = { id: newId(), title: t("Untitled"), autoTitle: true, content: "", createdAt: now, updatedAt: now };
      docs = [blank];
      this.schedule(blank.id);
    }
    this.set({ docs });
    if (this.state.activeId === id) {
      this.set({ activeId: null });
      this.setActive(docs[0].id);
    }
    return doc;
  }

  restore(doc: Doc) {
    this.insert(doc, true);
    if (doc.sample) void this.refreshLanguage();
  }
}

let instance: DocStore | null = null;

export function getDocStore(): DocStore {
  instance ??= new DocStore();
  return instance;
}
