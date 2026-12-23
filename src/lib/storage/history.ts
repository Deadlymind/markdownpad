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

/** Kept because someone wanted it, or because the text is nowhere else. These go before one that was kept by itself. */
const isMeant = ({ reason }: Version): boolean => reason === "asked" || reason === "elsewhere";

/**
 * Which versions can go: all of the last hour stay, then one of every hour, and after a day one of
 * every day, as the clock on the wall counts them. It is the last one that was kept by hand, or
 * else the last one. Versions with a name are never among them.
 */
export function outdated(versions: readonly Version[], now: number): Version[] {
  const gone: Version[] = [];
  const kept = new Map<string, Version>();
  for (const version of [...versions].sort((a, b) => b.at - a.at)) {
    if (version.name) continue;
    const age = now - version.at;
    const date = new Date(version.at);
    const day = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    const slot = age < HOUR ? version.id : age < DAY ? `${day} ${date.getHours()}` : day;
    const other = kept.get(slot);
    if (!other) kept.set(slot, version);
    else if (isMeant(version) && !isMeant(other)) {
      gone.push(other);
      kept.set(slot, version);
    } else gone.push(version);
  }
  return [...gone, ...[...kept.values()].sort((a, b) => b.at - a.at).slice(MOST)];
}

export class HistoryStore {
  private readonly db = new Database("markdownpad-history", { versions: ["doc"] });
  /** The versions of the document that is open, newest first. */
  readonly shown = new Cell<{ doc: string; versions: readonly Version[] }>({ doc: "", versions: [] });
  /** One after the other, so that two changes at once cannot keep the same text twice. */
  private queue: Promise<unknown> = Promise.resolve();
  /** Looks after the pictures of a text that is kept. */
  private hold: (content: string) => Promise<unknown> = () => Promise.resolve();

  private next<T>(job: () => Promise<T>): Promise<T> {
    const done = this.queue.then(job);
    this.queue = done.catch(() => undefined);
    return done;
  }

  onKept(hold: (content: string) => Promise<unknown>): void {
    this.hold = hold;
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
    this.again();
  }

  /** Reads them again, because another tab may have kept some. */
  again(): void {
    void this.next(() => this.refresh(this.shown.get().doc)).catch(() => undefined);
  }

  /** Keeps a text, unless it is the same as the newest version. Returns whether there was anything to keep. */
  keep(doc: Pick<Doc, "id" | "title" | "content">, reason: Reason, at = Date.now()): Promise<boolean> {
    return this.next(async () => {
      const versions = await this.list(doc.id);
      if (doc.content.trim() === "" || versions[0]?.content === doc.content) return false;
      const version: Version = { id: newId(), doc: doc.id, at, title: doc.title, content: doc.content, reason };
      await this.db.put("versions", version);
      await this.hold(version.content).catch(() => undefined);
      await this.db.delete("versions", ...outdated([version, ...versions], Date.now()).map(({ id }) => id));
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
      await this.db.put("versions", ...versions);
      if (versions[0]) await this.refresh(versions[0].doc);
    });
  }

  /** Takes out everything of a document that was deleted, and returns it in case that is undone. */
  forget(doc: string): Promise<Version[]> {
    return this.next(async () => {
      const versions = await this.list(doc);
      await this.db.delete("versions", ...versions.map(({ id }) => id));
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
    // Of a document that was deleted, or that is being cleared with all the others, nothing is kept.
    if (since && seen && store.get(seen.id) && !store.isHalted) void history.keep(seen, "pause").catch(() => undefined);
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
    // The untouched sample changes its text with the language. That is nobody's work. And what was written in another tab is kept there.
    if (doc.sample || store.isStored(doc)) return;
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
