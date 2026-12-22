/**
 * A very small promise wrapper around IndexedDB. When the browser refuses it, as some private
 * windows do, everything is kept in memory instead and the page says that it will not last.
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
      () => {
        this.persistent = false;
      },
    );
    return this.opening;
  }

  private kept(name: Name): Map<string, Item> {
    let items = this.memory.get(name);
    if (!items) {
      items = new Map();
      this.memory.set(name, items);
    }
    return items;
  }

  private async store(name: Name, mode: IDBTransactionMode): Promise<IDBObjectStore | null> {
    await this.init();
    return this.db ? this.db.transaction(name, mode).objectStore(name) : null;
  }

  async all<T extends Item>(name: Name): Promise<T[]> {
    const store = await this.store(name, "readonly");
    return store ? ((await wrap(store.getAll())) as T[]) : ([...this.kept(name).values()] as T[]);
  }

  /** Every item whose `index` has this value. */
  async where<T extends Item>(name: Name, index: string & keyof T, value: string): Promise<T[]> {
    const store = await this.store(name, "readonly");
    return store ? ((await wrap(store.index(index).getAll(value))) as T[]) : ([...this.kept(name).values()] as T[]).filter((item) => item[index] === value);
  }

  async get<T extends Item>(name: Name, id: string): Promise<T | undefined> {
    const store = await this.store(name, "readonly");
    return store ? ((await wrap(store.get(id))) as T | undefined) : (this.kept(name).get(id) as T | undefined);
  }

  async put(name: Name, value: Item): Promise<void> {
    const store = await this.store(name, "readwrite");
    if (store) await wrap(store.put(value));
    else this.kept(name).set(value.id, value);
  }

  async delete(name: Name, id: string): Promise<void> {
    const store = await this.store(name, "readwrite");
    if (store) await wrap(store.delete(id));
    else this.kept(name).delete(id);
  }

  async clear(name: Name): Promise<void> {
    const store = await this.store(name, "readwrite");
    if (store) await wrap(store.clear());
    else this.kept(name).clear();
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
