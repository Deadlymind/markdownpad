import { Cell } from "@/lib/cell";
import { Database, newId } from "./db";
import type { Doc, DocStore } from "./doc-store";

/**
 * Earlier versions of every document. They are kept without being asked for: the state before the
 * first change, then after every pause, and thinned out as they get older. A version is the whole
 * text, which keeps this simple; texts are small.
 */

export type Reason = "asked" | "before" | "pause" | "elsewhere";

export type Version = {
  id: string;
  /** The document it belongs to. */
  doc: string;
  at: number;
  title: string;
  content: string;
  /** Given by hand. A version with a name stays for good. */
  name?: string;
  reason: Reason;
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Versions without a name that are kept of one document. */
const MOST = 60;

/**
 * Which versions can go: all of the last hour stay, then the last one of every hour, and after a
 * day the last one of every day. Versions with a name are never among them.
 */
export function outdated(versions: readonly Version[], now: number): Version[] {
  const gone: Version[] = [];
  const kept: Version[] = [];
  const slots = new Set<string>();
  for (const version of [...versions].sort((a, b) => b.at - a.at)) {
    if (version.name) continue;
    const age = now - version.at;
    const slot = age < HOUR ? version.id : age < DAY ? `h${Math.floor(version.at / HOUR)}` : `d${Math.floor(version.at / DAY)}`;
    if (slots.has(slot)) gone.push(version);
    else {
      slots.add(slot);
      kept.push(version);
    }
  }
  return [...gone, ...kept.slice(MOST)];
}

export class HistoryStore {
  private readonly db = new Database("markdownpad-history", { versions: ["doc"] });
  /** The versions of the document that is open, newest first. */
  readonly shown = new Cell<{ doc: string; versions: readonly Version[] }>({ doc: "", versions: [] });
  /** One after the other, so that two changes at once cannot keep the same text twice. */
  private queue: Promise<unknown> = Promise.resolve();

  private next<T>(job: () => Promise<T>): Promise<T> {
    const done = this.queue.then(job);
    this.queue = done.catch(() => undefined);
    return done;
  }

  private async list(doc: string): Promise<Version[]> {
    return (await this.db.where<Version>("versions", "doc", doc)).sort((a, b) => b.at - a.at);
  }

  private async refresh(doc: string): Promise<void> {
    if (this.shown.get().doc === doc) this.shown.set({ doc, versions: await this.list(doc) });
  }

  /** Shows the versions of this document from now on. */
  show(doc: string): void {
    if (this.shown.get().doc === doc) return;
    this.shown.set({ doc, versions: [] });
    void this.next(() => this.refresh(doc)).catch(() => undefined);
  }

  /** Keeps a text, unless it is the same as the newest version. Returns whether there was anything to keep. */
  keep(doc: Pick<Doc, "id" | "title" | "content">, reason: Reason, at = Date.now()): Promise<boolean> {
    return this.next(async () => {
      const versions = await this.list(doc.id);
      if (doc.content.trim() === "" || versions[0]?.content === doc.content) return false;
      const version: Version = { id: newId(), doc: doc.id, at, title: doc.title, content: doc.content, reason };
      await this.db.put("versions", version);
      for (const old of outdated([version, ...versions], Date.now())) await this.db.delete("versions", old.id);
      await this.refresh(doc.id);
      return true;
    });
  }

  rename(version: Version, name: string): Promise<void> {
    return this.next(async () => {
      const next = { ...version };
      const short = name.trim().slice(0, 60);
      if (short) next.name = short;
      else delete next.name;
      await this.db.put("versions", next);
      await this.refresh(version.doc);
    });
  }

  remove(version: Version): Promise<void> {
    return this.next(async () => {
      await this.db.delete("versions", version.id);
      await this.refresh(version.doc);
    });
  }

  put(versions: readonly Version[]): Promise<void> {
    return this.next(async () => {
      for (const version of versions) await this.db.put("versions", version);
      if (versions[0]) await this.refresh(versions[0].doc);
    });
  }

  /** Takes out everything of a document that was deleted, and returns it in case that is undone. */
  forget(doc: string): Promise<Version[]> {
    return this.next(async () => {
      const versions = await this.list(doc);
      for (const version of versions) await this.db.delete("versions", version.id);
      return versions;
    });
  }

  /** The texts of all versions of all documents, to see which pictures are still in use. */
  async contents(): Promise<string[]> {
    return (await this.db.all<Version>("versions")).map(({ content }) => content);
  }

  clear(): Promise<void> {
    return this.next(() => this.db.clear("versions"));
  }
}

const PAUSE = 45_000;
const LONGEST = 5 * MINUTE;

/** Watches the open document and decides when a version is due. Returns a way to stop it. */
export function keepVersions(store: DocStore, history: HistoryStore): () => void {
  let seen: Doc | undefined;
  /** When the first change since the last version was made, or 0. */
  let since = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const settle = () => {
    clearTimeout(timer);
    if (since && seen) void history.keep(seen, "pause").catch(() => undefined);
    since = 0;
  };
  const look = () => {
    const { activeId, ready } = store.getSnapshot();
    const doc = ready ? store.get(activeId) : undefined;
    if (doc?.id !== seen?.id) {
      settle();
      seen = doc;
      if (doc) history.show(doc.id);
      return;
    }
    if (!doc || !seen || doc.content === seen.content) {
      seen = doc;
      return;
    }
    const before = seen;
    seen = doc;
    // The untouched sample changes its text with the language. That is nobody's work.
    if (doc.sample) return;
    if (!since) {
      since = Date.now();
      void history.keep(before, "before", before.updatedAt).catch(() => undefined);
    }
    clearTimeout(timer);
    if (Date.now() - since > LONGEST) settle();
    else timer = setTimeout(settle, PAUSE);
  };

  const leave = () => {
    if (document.visibilityState === "hidden") settle();
  };
  look();
  const stop = store.subscribe(look);
  document.addEventListener("visibilitychange", leave);
  window.addEventListener("pagehide", settle);
  return () => {
    stop();
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", leave);
    window.removeEventListener("pagehide", settle);
  };
}

let instance: HistoryStore | null = null;

export function getHistory(): HistoryStore {
  instance ??= new HistoryStore();
  return instance;
}
