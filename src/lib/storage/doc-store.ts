import { locale, t } from "@/i18n";
import { SAMPLE_IMAGE, sampleImageSvg, sampleText } from "@/lib/markdown/sample";
import { deriveTitle } from "@/lib/title";
import { type Library, newId, openLibrary, type StoredDoc } from "./db";
import { ImageStore } from "./images";
import { type Found, LastWords } from "./last";
import { distance, merge, same, settle, takesAway } from "./merge";

export type Doc = StoredDoc;

export type DocState = {
  /** False until the documents have been read from the browser's storage. */
  ready: boolean;
  /** False when the browser refuses storage and documents only live in memory. */
  persistent: boolean;
  /** True while a change could not be written, for example because the device is full. */
  failing: boolean;
  /** True while a change is on its way into the storage. */
  saving: boolean;
  /** Most recently opened or made first. */
  docs: readonly Doc[];
  activeId: string | null;
};

/** What one page tells the others. */
type Word =
  | { kind: "saved" | "removed"; id: string }
  /** The page may be closing. What it could not save any more lies where `LastWords` puts it. */
  | { kind: "left" }
  /** Two texts did not go together. The one of the page that hears this may be among the versions now. */
  | { kind: "clash"; id: string }
  /** Everything is about to be cleared, and then: it has been. */
  | { kind: "clearing" }
  | { kind: "cleared" };

/** What becomes of a document that more than one page holds. */
export type News = {
  /** Another text did not go together with the one here. It has to be kept as a version. Where that fails, it becomes a document. */
  clash: (theirs: Doc) => Promise<unknown>;
  /** The same, seen from the other page: it has kept a text, and it may be the one from here. */
  clashed: (id: string) => void;
  /** Deleted elsewhere, and still here because someone is writing in it. */
  stayed: (doc: Doc) => void;
  /** The text that was here has made way for one that somebody else has stored without a word, as the classic design does. */
  replaced: (doc: Doc) => void;
};

const CHANNEL = "markdownpad";
const ACTIVE_KEY = "markdownpad:active-doc";
const SAVE_DELAY = 400;
/** Someone who types without a pause does not wait longer than this for the text to be safe. */
const SAVE_AT_LATEST = 5000;
/** After a failure it is tried again, every time after twice as long. */
const AGAIN = 2000;
const AGAIN_AT_LATEST = 60_000;
/** How often a document is put together again with what another page has written in the same moment. */
const TURNS = 8;
/** A page that was only sent to the background saves by itself. This long the others leave its words alone. */
const PATIENCE = 700;
/** The classic design stores a change as long as this after the last key. */
const MOMENT = 1000;
/** How long the pages take at most to hear that everything is being cleared, and how long they wait for it. */
const HEARING = 200;
const CLEARING = 10_000;
const INITIAL: DocState = { ready: false, persistent: true, failing: false, saving: false, docs: [], activeId: null };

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
  /** Every document as the database is known to hold it. */
  private readonly stored = new Map<string, Doc>();
  /** Every document as a tab with the classic design may still have it: as it was when this page opened, or as it was last stored there. */
  private readonly beside = new Map<string, Doc>();
  /** The documents that are not stored as they are here. One that is not here any more is to be deleted. */
  private readonly dirty = new Set<string>();
  /** Those that are on their way into the database at this moment. */
  private readonly running = new Set<string>();
  /** One after the other, so that nothing is compared with a state that is about to change. */
  private queue: Promise<unknown> = Promise.resolve();
  private words: LastWords | null = null;
  /** What closed pages have left behind, as long as the database does not have it. */
  private found: Found[] = [];
  /** When the first change was made, or tried in vain, that is not saved yet. */
  private since = 0;
  private again = AGAIN;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private starting: Promise<void> | null = null;
  private channel: BroadcastChannel | null = null;
  private listening = false;
  /** The page is closing, or in the background, where the browser may end it at any time. */
  private leaving = false;
  /** Everything is being cleared, so nothing is written. */
  private halted = false;
  private news: News = { clash: () => Promise.reject(new Error("Nobody keeps versions")), clashed: () => undefined, stayed: () => undefined, replaced: () => undefined };
  private alsoKept: () => void = () => undefined;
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

  private get last(): LastWords {
    this.words ??= new LastWords(() => localStorage, newId());
    return this.words;
  }

  private next<T>(job: () => Promise<T>): Promise<T> {
    const done = this.queue.then(job);
    this.queue = done.catch(() => undefined);
    return done;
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
    this.set({ docs });
    const found = this.last.all();
    const kept = this.takeUp(found);
    let activeId: string | null = null;
    try {
      activeId = localStorage.getItem(ACTIVE_KEY);
    } catch {
      // Storage can be blocked; the first document is opened instead.
    }
    if (!this.get(activeId)) activeId = this.state.docs[0].id;
    this.set({ ready: true, persistent: this.db.persistent, docs: found.length > 0 ? sorted(this.state.docs) : this.state.docs, activeId });
    if (found.length > 0) void this.next(() => this.letGo(found, kept)).catch(() => undefined);
    if (this.listening) return;
    this.listening = true;

    window.addEventListener("pagehide", () => this.leave());
    window.addEventListener("pageshow", () => this.comeBack());
    // Whoever goes over to another window may write in the same document there, and come back.
    window.addEventListener("blur", () => void this.flush());
    window.addEventListener("focus", () => this.comeBack());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") this.leave();
      else this.comeBack();
    });
    if (this.db.persistent && "BroadcastChannel" in window) {
      this.channel = new BroadcastChannel(CHANNEL);
      this.channel.onmessage = (event: MessageEvent<Word>) => void this.hear(event.data).catch(() => undefined);
    }
    // Someone who comes from the classic design has left a tab behind that stores its last words only now.
    if (this.db.persistent) setTimeout(() => void this.next(() => this.lookAround()).catch(() => undefined), MOMENT);
  }

  /** Every document there is. On a first visit that is the sample. */
  private async read(): Promise<Doc[]> {
    const docs = sorted(await this.db.all<Doc>("docs"));
    this.stored.clear();
    this.beside.clear();
    for (const doc of docs) {
      this.stored.set(doc.id, doc);
      this.beside.set(doc.id, doc);
    }
    if (docs.length > 0) return docs.map((doc) => (isOldSample(doc) ? { ...doc, sample: true } : doc));
    const welcome = await this.makeSample();
    await this.db.put("docs", welcome);
    this.stored.set(welcome.id, welcome);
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

  listen(news: News): void {
    this.news = news;
  }

  /** Another page has saved, removed or cleared something. */
  private async hear(word: Word): Promise<void> {
    if (word.kind === "clearing" || word.kind === "cleared") {
      this.halt();
      if (word.kind === "clearing") return;
      this.guard(false);
      location.reload();
      return;
    }
    if (word.kind === "left") {
      setTimeout(() => void this.next(() => this.pickUp()).catch(() => undefined), PATIENCE);
      return;
    }
    await this.next(() => this.look(word.id, true));
    if (word.kind === "clash" && this.get(word.id)) this.news.clashed(word.id);
  }

  /** Looks at a document in the database again, because another page may have changed it. It has `told` so, or perhaps it has not. */
  private async look(id: string, told = false): Promise<void> {
    const there = await this.db.get<Doc>("docs", id);
    const known = this.stored.get(id);
    if (there) {
      if (!known || !same(there, known)) await this.take(there, told);
      return;
    }
    // One that was never stored has not been deleted either.
    if (!known) return;
    this.stored.delete(id);
    this.beside.delete(id);
    const mine = this.get(id);
    if (!mine) return;
    if (!this.dirty.has(id)) this.drop(id);
    else {
      this.schedule(id);
      this.news.stayed(mine);
    }
  }

  /** Looks at everything again that may have changed without a word: the document that is open, and what was made or deleted elsewhere. */
  private async lookAround(): Promise<void> {
    const there = new Set(await this.db.keys("docs"));
    const unsure = new Set([...there].filter((id) => !this.stored.has(id)));
    for (const id of this.stored.keys()) if (!there.has(id)) unsure.add(id);
    if (this.state.activeId) unsure.add(this.state.activeId);
    for (const id of unsure) await this.look(id);
  }

  /** Takes in what another page has stored. What is not saved here yet goes together with it. Done when neither text can get lost. */
  private async take(theirs: Doc, told: boolean): Promise<void> {
    const { id } = theirs;
    const known = this.stored.get(id);
    const mine = this.get(id);
    const beside = told ? undefined : this.beside.get(id);
    // A tab with the classic design writes over whatever is stored, in the text it has. What it has changed shows against that one.
    const base = beside && known && distance(beside, theirs) < distance(known, theirs) ? beside : known;
    this.stored.set(id, theirs);
    if (!told) this.beside.set(id, theirs);
    if (!this.dirty.has(id)) {
      if (base === known || !mine) {
        this.put(theirs);
        if (!told && mine && takesAway(mine, theirs)) this.news.replaced(mine);
        return;
      }
      this.schedule(id);
    }
    // Deleted here a moment ago. That counts.
    if (!mine) return;
    const { doc, lost } = merge(base, mine, theirs);
    this.put(doc);
    if (lost) await this.setAside(theirs);
    else if (!told && takesAway(mine, doc)) this.news.replaced(mine);
  }

  private async setAside(doc: Doc): Promise<void> {
    try {
      await this.news.clash(doc);
      this.tell({ kind: "clash", id: doc.id });
    } catch {
      this.insert(this.copyOf(doc), false);
    }
  }

  /** Puts a document in its place in the list, or at the top of it. */
  private put(doc: Doc): void {
    const { docs } = this.state;
    this.set({ docs: docs.some(({ id }) => id === doc.id) ? docs.map((one) => (one.id === doc.id ? doc : one)) : [doc, ...docs] });
  }

  /** True for a document that is here just as it is in the database, whoever has put it there. */
  isStored(doc: Doc): boolean {
    return this.stored.get(doc.id) === doc;
  }

  // Closing and coming back --------------------------------------------------------------------

  /** Writes down what the database does not have yet, in a place that takes it at once. */
  private note(): boolean {
    const ids = this.db.persistent ? new Set([...this.dirty, ...this.running]) : new Set(this.state.docs.filter(isOwn).map(({ id }) => id));
    for (const id of ids) if (this.last.write(id, this.get(id) ?? null, this.stored.get(id))) this.release(id);
    return ids.size > 0;
  }

  private leave(): void {
    if (this.halted) return;
    this.leaving = true;
    if (this.note()) this.tell({ kind: "left" });
    void this.flush();
    this.alsoKept();
  }

  /** What else is to be kept when the page may end at any moment. It comes after the documents, because there is little room. */
  whenLeaving(keep: () => void): void {
    this.alsoKept = keep;
  }

  /** Another page may have written in the meantime without being heard here. */
  private comeBack(): void {
    this.leaving = false;
    if (this.db.persistent) void this.next(() => this.lookAround()).catch(() => undefined);
    if (this.state.failing) void this.flush();
  }

  /** What the pages have left behind for this document is in it now, and that is safe. */
  private release(id: string): void {
    this.found = this.found.filter((left) => {
      if (left.id === id) this.last.release(left);
      return left.id !== id;
    });
  }

  /** Puts what closed pages have left behind into their documents. What does not go there becomes a version. */
  private takeUp(found: readonly Found[]): Promise<unknown>[] {
    const kept: Promise<unknown>[] = [];
    for (const left of found) {
      const { id } = left;
      const { doc, aside } = settle(left, this.stored.get(id), this.dirty.has(id) ? this.get(id) : undefined);
      if (doc) {
        this.dirty.add(id);
        this.put(doc);
      } else if (doc === null) {
        this.dirty.add(id);
        this.drop(id);
      }
      if (aside) kept.push(this.setAside(aside).then(() => this.found.push(left)));
      else this.found.push(left);
    }
    return kept;
  }

  /** What was left behind can go as soon as the database has all of it. */
  private async letGo(found: readonly Found[], kept: readonly Promise<unknown>[]): Promise<void> {
    await Promise.all([this.save(), ...kept]);
    for (const { id } of found) this.isSafe(id);
  }

  private async pickUp(): Promise<void> {
    const found = this.last.all().filter(({ key }) => !this.found.some((left) => left.key === key));
    for (const { id } of found) await this.look(id);
    if (found.length > 0) await this.letGo(found, this.takeUp(found));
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
    if (this.db.persistent) void this.next(() => this.look(id)).catch(() => undefined);
  }

  private wait(time: number): void {
    if (this.halted) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), time);
  }

  private schedule(id: string): void {
    if (this.dirty.size === 0) this.since = Date.now();
    this.dirty.add(id);
    if (!this.state.saving) this.set({ saving: true });
    // Where nothing can be kept, the question stands from the first letter on, and stays.
    if (!this.db.persistent) this.guard(true);
    // A page that is closing has no later.
    if (this.leaving) this.leave();
    else this.wait(Math.max(0, Math.min(SAVE_DELAY, this.since + SAVE_AT_LATEST - Date.now())));
  }

  /** Writes every pending change now. Returns whether all of it is safe. */
  flush(): Promise<boolean> {
    if (this.timer && !this.halted) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    return this.next(() => this.save());
  }

  private async save(): Promise<boolean> {
    if (this.halted) return false;
    let failing = false;
    try {
      let ids = [...this.dirty];
      for (let turn = 0; ids.length > 0 && turn < TURNS; turn++) ids = await this.write(ids);
      this.again = AGAIN;
    } catch {
      failing = true;
      this.since = Date.now();
      // Perhaps there is room where the last words of a page go.
      this.note();
    }
    const saving = this.dirty.size > 0;
    if (saving && !this.timer) {
      this.wait(failing ? this.again : SAVE_DELAY);
      if (failing) this.again = Math.min(this.again * 2, AGAIN_AT_LATEST);
    }
    if (this.db.persistent) this.guard(failing);
    if (failing !== this.state.failing || saving !== this.state.saving) this.set({ failing, saving });
    return !failing;
  }

  /**
   * Stores these documents as they are here. Where another page has changed one of them, nothing is written
   * over: both changes go together here, and the answer names it, because it wants another turn.
   */
  private async write(ids: readonly string[]): Promise<string[]> {
    const docs = ids.flatMap((id) => this.get(id) ?? []);
    const gone = ids.filter((id) => !this.get(id));
    for (const id of ids) {
      this.dirty.delete(id);
      this.running.add(id);
    }
    let others: Doc[];
    try {
      others = await this.db.replace<Doc>("docs", docs, (there, doc) => {
        const known = this.stored.get(doc.id);
        return (known !== undefined && same(there, known)) || same(there, doc);
      });
      await this.db.delete("docs", ...gone);
    } catch (error) {
      for (const id of ids) this.dirty.add(id);
      throw error;
    } finally {
      for (const id of ids) this.running.delete(id);
    }
    const again = others.map(({ id }) => id);
    for (const id of again) this.dirty.add(id);
    for (const doc of docs) {
      if (again.includes(doc.id)) continue;
      this.stored.set(doc.id, doc);
      this.isSafe(doc.id);
      this.tell({ kind: "saved", id: doc.id });
    }
    for (const id of gone) {
      this.stored.delete(id);
      this.beside.delete(id);
      if (!this.dirty.has(id)) this.last.dropAll(id);
      this.tell({ kind: "removed", id });
    }
    for (const theirs of others) await this.take(theirs, false);
    return again;
  }

  /** The database has this document. If nothing has changed since, nobody has to remember it any more. */
  private isSafe(id: string): void {
    if (this.dirty.has(id) || !this.db.persistent) return;
    this.last.drop(id);
    this.release(id);
  }

  private insert(doc: Doc, activate: boolean): void {
    this.set({ docs: [doc, ...this.state.docs.filter(({ id }) => id !== doc.id)] });
    if (activate) this.setActive(doc.id);
    this.schedule(doc.id);
  }

  private change(id: string, change: (doc: Doc) => Doc): void {
    const doc = this.get(id);
    if (!doc) return;
    const next = { ...change(doc), here: Math.max(Date.now(), (doc.here ?? 0) + 1) };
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
    const copy = this.copyOf(doc);
    this.insert(copy, true);
    return copy;
  }

  private copyOf(doc: Doc): Doc {
    const now = Date.now();
    return { ...doc, id: newId(), title: t("{title} (copy)", { title: doc.title }), sample: false, autoTitle: false, createdAt: now, updatedAt: now };
  }

  /** Takes a document off the list. Something is always open, if only an empty page. */
  private drop(id: string): void {
    const at = this.state.docs.findIndex((doc) => doc.id === id);
    const docs = this.state.docs.filter((doc) => doc.id !== id);
    const empty = docs.length === 0;
    if (empty) {
      const now = Date.now();
      docs.push({ id: newId(), title: t("Untitled"), autoTitle: true, sample: false, content: "", createdAt: now, updatedAt: now });
    }
    if (this.state.activeId !== id) this.set({ docs });
    else {
      const next = docs[Math.min(Math.max(at, 0), docs.length - 1)];
      this.set({ docs, activeId: null });
      this.setActive(next.id);
    }
    if (empty) this.schedule(docs[0].id);
  }

  /** Deletes a document and returns it, so that this can be undone. */
  remove(id: string): Doc | undefined {
    const doc = this.get(id);
    if (!doc) return undefined;
    this.drop(id);
    this.dirty.add(id);
    void this.flush();
    return doc;
  }

  /** Brings a deleted document back. If it is there again already, someone has gone on writing in it. */
  restore(doc: Doc): void {
    if (this.get(doc.id)) this.setActive(doc.id);
    else this.insert(doc, true);
  }

  /** How many documents this browser holds, without opening any of them. */
  async count(): Promise<number> {
    const ids = new Set((await this.db.all<Doc>("docs")).map(({ id }) => id));
    for (const { id, doc } of this.last.all()) if (doc) ids.add(id);
    return ids.size;
  }

  /** True while everything is being cleared. */
  get isHalted(): boolean {
    return this.halted;
  }

  /** Stops writing, because everything is about to be cleared. If that does not happen, it goes on. */
  private halt(): void {
    this.halted = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.halted = false;
      this.timer = null;
      void this.flush();
    }, CLEARING);
  }

  /** Every document and every picture, for good, and with `others` whatever else belongs to them. The next visit starts with the sample. */
  async clear(others: () => Promise<void>): Promise<void> {
    // Opened only for this when the editor is not on the page.
    const channel = this.channel ?? ("BroadcastChannel" in window ? new BroadcastChannel(CHANNEL) : null);
    this.halt();
    // The other pages stop first. One that goes on writing would bring its document back.
    channel?.postMessage({ kind: "clearing" } satisfies Word);
    await new Promise((resolve) => setTimeout(resolve, HEARING));
    try {
      await this.next(() => this.db.clear("docs"));
      await this.db.clear("images");
      await others();
      this.dirty.clear();
      this.stored.clear();
      this.beside.clear();
      this.found = [];
      this.guard(false);
      this.starting = null;
      this.set(INITIAL);
      channel?.postMessage({ kind: "cleared" } satisfies Word);
    } finally {
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      this.halted = false;
      if (channel !== this.channel) channel?.close();
    }
  }
}

let instance: DocStore | null = null;

export function getDocStore(): DocStore {
  instance ??= new DocStore();
  return instance;
}
