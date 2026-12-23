import type { Database, StoredImage } from "./db";
import { newId } from "./db";
import { bareFile } from "./bare";

/** Markdown refers to locally stored images as `attachment:<id>`. */
export const ATTACHMENT_SCHEME = "attachment:";
export const ATTACHMENT_RE = /attachment:([a-z0-9-]+)/gi;
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

/**
 * Images pasted or dropped into a document, without the place and the names a camera wrote into them. The blobs live in IndexedDB; the preview shows
 * them through object URLs, and exports inline them as data URLs.
 */
export class ImageStore {
  private objectUrls = new Map<string, string>();
  private dataUrls = new Map<string, string>();

  constructor(private db: Database) {}

  async add(blob: Blob, name: string, id: string = newId()): Promise<string> {
    const image: StoredImage = { id, name, type: blob.type || "image/png", blob: await bareFile(blob), createdAt: Date.now() };
    await this.db.put("images", image);
    return id;
  }

  async has(id: string): Promise<boolean> {
    return (await this.db.get<StoredImage>("images", id)) !== undefined;
  }

  /** A `blob:` URL for the preview, or null when the image no longer exists. */
  async objectUrl(id: string): Promise<string | null> {
    const cached = this.objectUrls.get(id);
    if (cached) return cached;
    const image = await this.db.get<StoredImage>("images", id);
    if (!image) return null;
    const url = URL.createObjectURL(image.blob);
    this.objectUrls.set(id, url);
    return url;
  }

  /** The cached object URL, if this image has already been shown. */
  cachedObjectUrl(id: string): string | undefined {
    return this.objectUrls.get(id);
  }

  /** A `data:` URL for exports, or null when the image no longer exists. */
  async dataUrl(id: string): Promise<string | null> {
    const cached = this.dataUrls.get(id);
    if (cached) return cached;
    const image = await this.db.get<StoredImage>("images", id);
    if (!image) return null;
    // Pictures of earlier visits were stored as they came.
    const file = await bareFile(image.blob);
    const url = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error ?? new Error("Could not read the image"));
      reader.readAsDataURL(file);
    });
    this.dataUrls.set(id, url);
    return url;
  }

  /**
   * Removes images that no document refers to any more. Images added in the last day are kept,
   * so undoing a deletion shortly afterwards still finds its picture.
   */
  async collectGarbage(contents: string[]): Promise<void> {
    const used = new Set<string>();
    for (const content of contents) {
      for (const match of content.matchAll(ATTACHMENT_RE)) used.add(match[1]);
    }
    // A pristine walkthrough can switch to another local illustration at any time.
    const hasNotebook = [...used].some((id) => /^sample-notebook(?:-[a-z]{2})?$/.test(id));
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    for (const image of await this.db.all<StoredImage>("images")) {
      if (hasNotebook && /^sample-notebook(?:-[a-z]{2})?$/.test(image.id)) continue;
      if (!used.has(image.id) && image.createdAt < cutoff) await this.db.delete("images", image.id);
    }
  }
}
