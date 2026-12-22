/** What someone writes on the home page is kept there, and goes over to the editor with them. */

const HOME = "markdownpad:home";
/** The text that is on its way to the editor. */
const HANDOVER = "markdownpad:handover";

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** Returns whether the browser has taken it. */
const write = (key: string, text: string | null): boolean => {
  try {
    if (text === null) localStorage.removeItem(key);
    else localStorage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
};

/** The visitor's own text on the home page. Null while the page still shows what we have put there. */
class HomeText {
  private text: string | null | undefined;
  private readonly listeners = new Set<() => void>();

  get = (): string | null => {
    if (this.text === undefined) this.text = read(HOME);
    return this.text;
  };
  /** What the page was built with. */
  start = (): null => null;

  /** Returns whether it will still be there on the next visit. */
  set(text: string | null): boolean {
    this.text = text;
    const kept = write(HOME, text);
    for (const listener of this.listeners) listener();
    return kept;
  }

  watch = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    window.addEventListener("storage", this.heard);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) window.removeEventListener("storage", this.heard);
    };
  };

  /** Two tabs with the home page show the same text. */
  private readonly heard = ({ key, newValue }: StorageEvent): void => {
    if (key !== HOME && key !== null) return;
    this.text = newValue;
    for (const listener of this.listeners) listener();
  };
}

export const homeText = new HomeText();

/** Takes a text along to the editor. Returns false where the browser does not let it through. */
export const takeAlong = (text: string): boolean => write(HANDOVER, text);

/** What someone has brought along. It stays until it is safe in a document, see `unpacked`. */
export const broughtAlong = (): string | null => read(HANDOVER);

/** The text is a document now. On the home page it makes room for the first one again. */
export function unpacked(text: string): void {
  write(HANDOVER, null);
  if (read(HOME) === text) homeText.set(null);
}
