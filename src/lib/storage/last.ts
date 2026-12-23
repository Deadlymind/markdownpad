import { changeBetween } from "@/lib/editor/steps";
import type { StoredDoc } from "./db";

/**
 * What a page leaves behind when it closes. The database answers later, and a page that is closing may
 * not live to hear whether it has the words. localStorage takes them at once, so they stay there until
 * the database is known to have them. The page sees to that itself, or another one that is open, or
 * the next visit.
 */

export type Left = {
  id: string;
  /** The document as the page had it. Null when it was deleted there. */
  doc: StoredDoc | null;
  /** The time of the stored state it was made from. Null when nothing was stored yet. */
  base: number | null;
  /** Of a text too long for this place there is only what came into it, and where: `gone` letters made way at `from`, in a text of `size`. */
  cut?: { from: number; gone: number; size: number };
};

/** One of them, with the place where it lies. */
export type Found = Left & { key: string; raw: string };

export type Place = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

/** Goes through everything that lies there under a name that begins like this. Where nothing can be stored, there is nothing. */
export function each(place: () => Place, prefix: string, run: (key: string, place: Place) => void): void {
  try {
    const there = place();
    const keys = Array.from({ length: there.length }, (_, index) => there.key(index) ?? "");
    for (const key of keys) if (key.startsWith(prefix)) run(key, there);
  } catch {
    // Refused.
  }
}

const PREFIX = "markdownpad:last.";

export class LastWords {
  /** `place` may throw: some browsers refuse even the question for localStorage. `page` keeps two pages with the same document apart. */
  constructor(
    private readonly place: () => Place,
    private readonly page: string,
  ) {}

  private name(id: string): string {
    return `${PREFIX}${id}.${this.page}`;
  }

  /** Writes down a document as it is now, `null` for one that was deleted. Returns whether there was room for it. */
  write(id: string, doc: StoredDoc | null, stored: StoredDoc | undefined): boolean {
    const left: Left = { id, doc, base: stored?.updatedAt ?? null };
    try {
      const place = this.place();
      try {
        place.setItem(this.name(id), JSON.stringify(left));
      } catch (error) {
        if (!doc || !stored) throw error;
        const { from, gone, came } = changeBetween(stored.content, doc.content);
        const cut = { from, gone: gone.length, size: stored.content.length };
        place.setItem(this.name(id), JSON.stringify({ ...left, doc: { ...doc, content: came }, cut } satisfies Left));
      }
      return true;
    } catch {
      return false;
    }
  }

  /** The database has it now. */
  drop(id: string): void {
    try {
      this.place().removeItem(this.name(id));
    } catch {
      // Nothing can be stored here, so there is nothing.
    }
  }

  /** The document is gone, and with it what any page had to say about it. */
  dropAll(id: string): void {
    this.each((key, place) => {
      if (key.startsWith(`${PREFIX}${id}.`)) place.removeItem(key);
    });
  }

  /** Everything that other pages have left behind. */
  all(): Found[] {
    const found: Found[] = [];
    this.each((key, place) => {
      if (key.endsWith(`.${this.page}`)) return;
      const raw = place.getItem(key) ?? "";
      try {
        const left = JSON.parse(raw) as Left | null;
        if (left?.id && (left.doc === null || typeof left.doc?.content === "string")) found.push({ ...left, key, raw });
      } catch {
        // Not one of ours, or damaged. It stays where it is.
      }
    });
    return found.sort((a, b) => (a.doc?.updatedAt ?? 0) - (b.doc?.updatedAt ?? 0));
  }

  /** What was found is safe elsewhere. If the page that wrote it has come back and written something new, that stays. */
  release({ key, raw }: Found): void {
    this.each((name, place) => {
      if (name === key && place.getItem(key) === raw) place.removeItem(key);
    });
  }

  private each(run: (key: string, place: Place) => void): void {
    each(this.place, PREFIX, run);
  }
}
