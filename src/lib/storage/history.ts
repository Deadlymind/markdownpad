import { Cell } from "@/lib/cell";
import { Database, newId } from "./db";
import type { Doc, DocStore } from "./doc-store";
import { each, type Place } from "./last";
import { takesAway } from "./merge";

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
  /** As in the document: when this text was last changed in this design. */
  here?: number;
};

type Kept = Pick<Doc, "id" | "title" | "content" | "here">;
const versionOf = ({ id, title, content, here }: Kept, reason: Reason, at: number): Version => ({ id: newId(), doc: id, at, title, content, reason, ...(here ? { here } : {}) });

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

/**
 * The newest version, if a tab that has not seen it has written over it. A tab with the classic design stores the text it
 * was opened with and what was changed in that, whatever lies there. `versions` begin with the newest.
 */
export function writtenOver([newest]: readonly Version[], doc: Pick<Doc, "content" | "here">): Version | null {
  return newest && (newest.here ?? 0) > (doc.here ?? 0) && takesAway(newest, doc) ? newest : null;
}

/** What a page leaves behind when it closes: the version that the database may not have taken any more. */
const NOTE = "markdownpad:version.";

/** When a document that has versions was first missed. */
const MISSED = "markdownpad:missed";

const read = (raw: string): Version | null => {
  try {
    const version = JSON.parse(raw) as Version | null;
    return version?.id && version.doc && typeof version.content === "string" ? version : null;
  } catch {
    return null;
  }
};

export class HistoryStore {
  private readonly db = new Database("markdownpad-history", { versions: ["doc"] });
  /** The versions of the document that is open, newest first. */
  readonly shown = new Cell<{ doc: string; versions: readonly Version[] }>({ doc: "", versions: [] });
  /** One after the other, so that two changes at once cannot keep the same text twice. */
  private queue: Promise<unknown> = Promise.resolve();
  /** Looks after the pictures of a text that is kept. */
  private hold: (content: string) => Promise<unknown> = () => Promise.resolve();

  /** `place` may throw: some browsers refuse even the question for localStorage. */
  constructor(private readonly place: () => Place = () => localStorage) {}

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

  /** Reads them again, because another tab may have kept some, or left some behind. */
  again(): void {
    void this.next(async () => {
      await this.takeUp().catch(() => undefined);
      await this.refresh(this.shown.get().doc);
    }).catch(() => undefined);
  }

  private async add(version: Version): Promise<boolean> {
    const versions = await this.list(version.doc);
    // One that a page has left behind may be there already, if the page ended before it could clear up.
    const isNew = version.content.trim() !== "" && versions[0]?.content !== version.content && versions.every(({ id }) => id !== version.id);
    if (isNew) {
      await this.db.put("versions", version);
      await this.hold(version.content).catch(() => undefined);
      await this.db.delete("versions", ...outdated([version, ...versions], Date.now()).map(({ id }) => id));
    }
    await this.refresh(version.doc);
    return isNew;
  }

  /** Keeps a text, unless it is the same as the newest version. Returns whether there was anything to keep. */
  keep(doc: Kept, reason: Reason, at = Date.now()): Promise<boolean> {
    return this.next(() => this.add(versionOf(doc, reason, at)));
  }

  /**
   * The same for a page that may end at any moment. The database answers later, so the text waits in
   * localStorage until it is there: for an instant, or until the next visit.
   */
  leave(doc: Kept, reason: Reason): void {
    const version = versionOf(doc, reason, Date.now());
    let noted = true;
    try {
      this.place().setItem(NOTE + version.id, JSON.stringify(version));
    } catch {
      noted = false;
    }
    void this.next<unknown>(() => (noted ? this.takeUp() : this.add(version))).catch(() => undefined);
  }

  /** Puts what pages have left behind where it belongs. */
  private async takeUp(): Promise<void> {
    const notes: { key: string; raw: string }[] = [];
    each(this.place, NOTE, (key, place) => notes.push({ key, raw: place.getItem(key) ?? "" }));
    for (const { key, raw } of notes) {
      const version = read(raw);
      if (version) await this.add(version);
      this.place().removeItem(key);
    }
  }

  /**
   * Looks whether the newest version was written over by a tab that has not seen it. Its words are nowhere else then,
   * so it stays as long as one from another tab, and what the document says now comes after it.
   */
  check(doc: Doc): Promise<boolean> {
    return this.next(async () => {
      const { doc: id, versions } = this.shown.get();
      const lost = writtenOver(id === doc.id ? versions : await this.list(doc.id), doc);
      if (!lost) return false;
      await this.db.put("versions", { ...lost, reason: isMeant(lost) ? lost.reason : "elsewhere" }, versionOf(doc, "before", Math.max(doc.updatedAt, lost.at + 1)));
      await this.hold(doc.content).catch(() => undefined);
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

  /**
   * The classic design deletes a document and knows nothing of its versions. They go once it has been missed for a day,
   * so that they are still there for someone who takes the deletion back.
   */
  sweep(docs: ReadonlySet<string>, now = Date.now()): Promise<void> {
    return this.next(async () => {
      const place = this.place();
      const before = JSON.parse(place.getItem(MISSED) ?? "{}") as Record<string, number>;
      const missed: Record<string, number> = {};
      for (const doc of await this.db.values<Version>("versions", "doc")) {
        if (docs.has(doc)) continue;
        const since = before[doc] ?? now;
        if (now - since < DAY) missed[doc] = since;
        else await this.db.delete("versions", ...(await this.list(doc)).map(({ id }) => id));
      }
      if (Object.keys(missed).length > 0) place.setItem(MISSED, JSON.stringify(missed));
      else place.removeItem(MISSED);
    });
  }

  /** The texts of all versions of all documents, to see which pictures are still in use. */
  async contents(): Promise<string[]> {
    return (await this.db.all<Version>("versions")).map(({ content }) => content);
  }

  clear(): Promise<void> {
    each(this.place, NOTE, (key, place) => place.removeItem(key));
    return this.next(() => this.db.clear("versions"));
  }
}

const PAUSE = 45_000;
const LONGEST = 5 * MINUTE;

/** Watches the open document and decides when a version is due. Says so when one was written over. Returns a way to stop it. */
export function keepVersions(store: DocStore, history: HistoryStore, over: () => void): () => void {
  let seen: Doc | undefined;
  /** When the first change since the last version was made, or 0. */
  let since = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const settle = (leaving = false) => {
    clearTimeout(timer);
    // Of a document that was deleted, or that is being cleared with all the others, nothing is kept.
    if (since && seen && store.get(seen.id) && !store.isHalted) {
      if (leaving) history.leave(seen, "pause");
      else void history.keep(seen, "pause").catch(() => undefined);
    }
    since = 0;
  };
  const look = () => {
    const { activeId, ready } = store.getSnapshot();
    const doc = ready ? store.get(activeId) : undefined;
    if (doc?.id !== seen?.id) {
      settle();
      seen = doc;
      if (doc) {
        history.show(doc.id);
        void history.check(doc).then((was) => was && over(), () => undefined);
      }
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

  look();
  const stop = store.subscribe(look);
  store.whenLeaving(() => settle(true));
  return () => {
    stop();
    // A link to another page of the app ends this one, too.
    settle(true);
    store.whenLeaving(() => undefined);
  };
}

let instance: HistoryStore | null = null;

export function getHistory(): HistoryStore {
  instance ??= new HistoryStore();
  return instance;
}
