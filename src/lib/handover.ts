/** Carries what someone wrote on the home page over to the editor. */

const KEY = "markdownpad:handover";

export function leaveText(text: string): void {
  try {
    localStorage.setItem(KEY, text);
  } catch {
    // Without storage the editor opens with its own document.
  }
}

/** Takes the text out, so that it arrives once. */
export function takeText(): string | null {
  try {
    const text = localStorage.getItem(KEY);
    if (text !== null) localStorage.removeItem(KEY);
    return text;
  } catch {
    return null;
  }
}
