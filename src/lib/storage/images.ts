import { bareFile } from "./bare";
import { type Library, newId, type StoredImage } from "./db";

/** Markdown refers to locally stored images as `attachment:<id>`. */
export const ATTACHMENT_SCHEME = "attachment:";
const ATTACHMENT_RE = /attachment:([a-z0-9-]+)/gi;
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const DAY = 24 * 60 * 60 * 1000;
/**
 * The classic design throws away every picture that no document shows and that is older than a day. It
 * knows nothing of earlier versions, so the pictures they need get a date that no clock will reach.
 */
export const HELD = Date.UTC(9999, 0);
/** The picture of the first document. Each design has its own, and looks after it by itself. */
const SAMPLE = /^sample-/;

/** The stored images a text refers to. */
export const picturesIn = (text: string): string[] => [...text.matchAll(ATTACHMENT_RE)].map(([, id]) => id);

/**
 * Images pasted or dropped into a document, without the place and the names a camera wrote into them. The blobs live in IndexedDB; the preview shows
 * them through object URLs, and exports inline them as data URLs.
 */
export class ImageStore {
  private readonly db: Library;
  private readonly objectUrls = new Map<string, string>();
  private readonly dataUrls = new Map<string, string>();

  constructor(db: Library) {
    this.db = db;
  }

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

  /** Keeps the pictures of a text, because an earlier version needs them, whatever becomes of the document. */
  async hold(content: string): Promise<void> {
    for (const id of new Set(picturesIn(content))) {
      const image = await this.db.get<StoredImage>("images", id);
      if (image && image.createdAt !== HELD) await this.db.put("images", { ...image, createdAt: HELD });
    }
  }

  /**
   * Removes images that no document and no earlier version refers to any more. Images added in the
   * last day are kept, so undoing a deletion shortly afterwards still finds its picture.
   */
  async collectGarbage(contents: readonly string[], earlier: () => Promise<readonly string[]>): Promise<void> {
    const shown = new Set(contents.flatMap(picturesIn));
    const images = await this.db.all<StoredImage>("images");
    const loose = images.filter(({ id, createdAt }) => !shown.has(id) && !SAMPLE.test(id) && (createdAt === HELD || createdAt < Date.now() - DAY));
    if (loose.length === 0) return;
    // All versions of all documents are a lot to read, so they are read only when a picture depends on them.
    const texts = await earlier();
    const before = new Set(texts.flatMap(picturesIn));
    const free = loose.filter(({ id }) => !before.has(id));
    await this.db.delete("images", ...free.filter(({ createdAt }) => createdAt !== HELD).map(({ id }) => id));
    // One whose last version has gone waits for a day like any other.
    await this.db.put("images", ...free.filter(({ createdAt }) => createdAt === HELD).map((image) => ({ ...image, createdAt: Date.now() })));
    for (const { id } of loose) if (before.has(id)) await this.hold(`${ATTACHMENT_SCHEME}${id}`);
  }
}
