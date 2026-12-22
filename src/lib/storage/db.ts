/**
 * A very small promise wrapper around IndexedDB. Two object stores:
 *  - `docs`   one record per document
 *  - `images` pasted or dropped images, kept as Blobs and referenced from Markdown as `attachment:<id>`
 *
 * If IndexedDB is unavailable (some private modes), everything falls back to memory and the
 * UI tells the user that documents will not survive a reload.
 */

export type StoredDoc = {
  id: string;
  title: string;
  /** While true, the title follows the first heading of the document. */
  autoTitle: boolean;
  /** Only the pristine, built-in walkthrough may follow the UI language. */
  sample?: boolean;
  content: string;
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

const DB_NAME = "markdownpad";
const DB_VERSION = 1;

type StoreName = "docs" | "images";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("docs")) db.createObjectStore("docs", { keyPath: "id" });
      if (!db.objectStoreNames.contains("images")) db.createObjectStore("images", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the database"));
    request.onblocked = () => reject(new Error("The database is blocked by another tab"));
  });
}

function wrap<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Database request failed"));
  });
}

export class Database {
  private db: IDBDatabase | null = null;
  private memory: Record<StoreName, Map<string, unknown>> = { docs: new Map(), images: new Map() };
  /** False when the app is running on the in-memory fallback. */
  persistent = false;

  async init(): Promise<void> {
    try {
      this.db = await open();
      this.persistent = true;
    } catch {
      this.db = null;
      this.persistent = false;
    }
  }

  private store(name: StoreName, mode: IDBTransactionMode): IDBObjectStore | null {
    if (!this.db) return null;
    return this.db.transaction(name, mode).objectStore(name);
  }

  async all<T>(name: StoreName): Promise<T[]> {
    const store = this.store(name, "readonly");
    if (!store) return [...this.memory[name].values()] as T[];
    return (await wrap(store.getAll())) as T[];
  }

  async keys(name: StoreName): Promise<string[]> {
    const store = this.store(name, "readonly");
    if (!store) return [...this.memory[name].keys()];
    return (await wrap(store.getAllKeys())) as string[];
  }

  async get<T>(name: StoreName, id: string): Promise<T | undefined> {
    const store = this.store(name, "readonly");
    if (!store) return this.memory[name].get(id) as T | undefined;
    return (await wrap(store.get(id))) as T | undefined;
  }

  async put(name: StoreName, value: { id: string }): Promise<void> {
    const store = this.store(name, "readwrite");
    if (!store) {
      this.memory[name].set(value.id, value);
      return;
    }
    await wrap(store.put(value));
  }

  async delete(name: StoreName, id: string): Promise<void> {
    const store = this.store(name, "readwrite");
    if (!store) {
      this.memory[name].delete(id);
      return;
    }
    await wrap(store.delete(id));
  }
}

export function newId(): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  let id = "";
  for (const b of bytes) id += (b % 36).toString(36);
  return id;
}
