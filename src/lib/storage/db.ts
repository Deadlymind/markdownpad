/**
 * A very small promise wrapper around IndexedDB. When the browser refuses it, as some private
 * windows do, everything is kept in memory instead and the page says that it will not last.
 *
 * The classic design of this app works with the same database: its version and the shape of the
 * documents and pictures belong to both. It leaves alone what it does not know, such as `folder`.
 */

export type StoredDoc = {
  id: string;
  title: string;
  /** While true, the title follows the first heading of the document. */
  autoTitle: boolean;
  /** Only the untouched, built-in document may follow the language of the page. */
  sample?: boolean;
  content: string;
  /** The folder it is kept in. A folder is there as long as something is in it. */
  folder?: string;
  createdAt: number;
  updatedAt: number;
  /**
   * When it was last changed in this design. The classic one hands it on as it has found it, so a
   * text with an older time comes from a tab that has not seen the newest one.
   */
  here?: number;
};

export type StoredImage = {
  id: string;
  name: string;
  type: string;
  blob: Blob;
  createdAt: number;
};

const VERSION = 1;

/** The stores of a database, each with the names of its indexes. */
type Plan = Readonly<Record<string, readonly string[]>>;

function open(name: string, plan: Plan): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available"));
      return;
    }
    const request = indexedDB.open(name, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const [store, indexes] of Object.entries(plan)) {
        if (db.objectStoreNames.contains(store)) continue;
        const made = db.createObjectStore(store, { keyPath: "id" });
        for (const index of indexes) made.createIndex(index, index);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the database"));
  });
}

function wrap<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Database request failed"));
  });
}

type Item = { id: string };
/** What can be done to the items of one store, in the database and in memory alike. */
type Shelf = { put: (item: Item) => unknown; delete: (id: string) => unknown; clear: () => unknown };

export class Database<Name extends string> {
  private readonly name: string;
  private readonly plan: Readonly<Record<Name, readonly string[]>>;
  private readonly memory = new Map<Name, Map<string, Item>>();
  private db: IDBDatabase | null = null;
  private opening: Promise<void> | null = null;
  /** False when everything is only in memory. */
  persistent = false;

  constructor(name: string, plan: Readonly<Record<Name, readonly string[]>>) {
    this.name = name;
    this.plan = plan;
  }

  init(): Promise<void> {
    this.opening ??= open(this.name, this.plan).then(
      (db) => {
        this.db = db;
        this.persistent = true;
        // A phone that needs memory closes databases of pages in the background. The next use opens it again.
        const forget = () => {
          this.db = null;
          this.opening = null;
        };
        db.onclose = forget;
        db.onversionchange = () => {
          db.close();
          forget();
        };
      },
      (error: unknown) => {
        // Refused from the start, everything goes on in memory. Later it is a change that could not be saved.
        if (!this.persistent) return;
        this.opening = null;
        throw error;
      },
    );
    return this.opening;
  }

  /** A database that opens but cannot be read is as good as none: everything goes on in memory. */
  giveUp(): void {
    this.db?.close();
    this.db = null;
    this.persistent = false;
    this.opening = Promise.resolve();
  }

  private kept(name: Name): Map<string, Item> {
    let items = this.memory.get(name);
    if (!items) {
      items = new Map();
      this.memory.set(name, items);
    }
    return items;
  }

  /** Null when everything is in memory. */
  private async begin(name: Name, mode: IDBTransactionMode): Promise<IDBTransaction | null> {
    await this.init();
    try {
      return this.db?.transaction(name, mode) ?? null;
    } catch {
      // The browser has closed the connection without a word. It is opened again, once.
      this.opening = null;
      await this.init();
      return this.db?.transaction(name, mode) ?? null;
    }
  }

  private async store(name: Name): Promise<IDBObjectStore | null> {
    return (await this.begin(name, "readonly"))?.objectStore(name) ?? null;
  }

  /**
   * Changes items in one go: all of it is stored, or nothing. It is done when the browser says so for the
   * whole, because a full disk shows only at the very end.
   */
  private async change(name: Name, work: (shelf: Shelf) => void): Promise<void> {
    const transaction = await this.begin(name, "readwrite");
    if (!transaction) {
      const items = this.kept(name);
      work({ put: (item) => items.set(item.id, item), delete: (id) => items.delete(id), clear: () => items.clear() });
      return;
    }
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error("The database gave up"));
      work(transaction.objectStore(name));
      // Otherwise the browser waits for the page before it stores anything, and a page that is closing never answers.
      transaction.commit?.();
    });
  }

  /**
   * Stores items, but only over what this page knows to lie there. Where another page has been quicker,
   * its item stays, and comes back in the answer.
   */
  async replace<T extends Item>(name: Name, items: readonly T[], fits: (there: T, item: T) => boolean): Promise<T[]> {
    if (items.length === 0) return [];
    const transaction = await this.begin(name, "readwrite");
    if (!transaction) {
      // In memory there is nobody else.
      for (const item of items) this.kept(name).set(item.id, item);
      return [];
    }
    const others: T[] = [];
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error("The database gave up"));
      const store = transaction.objectStore(name);
      items.forEach((item, index) => {
        const asked = store.get(item.id);
        asked.onsuccess = () => {
          const there = asked.result as T | undefined;
          if (there && !fits(there, item)) others.push(there);
          else store.put(item);
          if (index === items.length - 1) transaction.commit?.();
        };
      });
    });
    return others;
  }

  async all<T extends Item>(name: Name): Promise<T[]> {
    const store = await this.store(name);
    return store ? ((await wrap(store.getAll())) as T[]) : ([...this.kept(name).values()] as T[]);
  }

  /** The names of all items, without reading any of them. */
  async keys(name: Name): Promise<string[]> {
    const store = await this.store(name);
    return store ? ((await wrap(store.getAllKeys())) as string[]) : [...this.kept(name).keys()];
  }

  /** Every item whose `index` has this value. */
  async where<T extends Item>(name: Name, index: string & keyof T, value: string): Promise<T[]> {
    const store = await this.store(name);
    return store ? ((await wrap(store.index(index).getAll(value))) as T[]) : ([...this.kept(name).values()] as T[]).filter((item) => item[index] === value);
  }

  /** Every value that this `index` has, once, without reading any item. */
  async values<T extends Item>(name: Name, index: string & keyof T): Promise<string[]> {
    const store = await this.store(name);
    if (!store) return [...new Set(([...this.kept(name).values()] as T[]).map((item) => String(item[index])))];
    return new Promise((resolve, reject) => {
      const values: string[] = [];
      const request = store.index(index).openKeyCursor(null, "nextunique");
      request.onerror = () => reject(request.error ?? new Error("Database request failed"));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) resolve(values);
        else {
          values.push(String(cursor.key));
          cursor.continue();
        }
      };
    });
  }

  async get<T extends Item>(name: Name, id: string): Promise<T | undefined> {
    const store = await this.store(name);
    return store ? ((await wrap(store.get(id))) as T | undefined) : (this.kept(name).get(id) as T | undefined);
  }

  async put<T extends Item>(name: Name, ...items: readonly T[]): Promise<void> {
    if (items.length > 0) await this.change(name, (shelf) => items.forEach((item) => shelf.put(item)));
  }

  async delete(name: Name, ...ids: readonly string[]): Promise<void> {
    if (ids.length > 0) await this.change(name, (shelf) => ids.forEach((id) => shelf.delete(id)));
  }

  clear(name: Name): Promise<void> {
    return this.change(name, (shelf) => shelf.clear());
  }
}

/** The documents, and the pictures they refer to as `attachment:<id>`. */
export const openLibrary = () => new Database("markdownpad", { docs: [], images: [] });
export type Library = ReturnType<typeof openLibrary>;

export function newId(): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  let id = "";
  for (const byte of bytes) id += (byte % 36).toString(36);
  return id;
}
