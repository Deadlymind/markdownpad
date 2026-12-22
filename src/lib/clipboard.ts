/**
 * Puts something on the clipboard that may still be in the making. Safari lets a page do that only while it
 * answers a click, so the browser hears of it at once and gets the content as soon as it is there.
 */
async function put(kinds: Record<string, Promise<string>>): Promise<void> {
  const parts = Object.entries(kinds).map(([type, text]) => [type, text.then((made) => new Blob([made], { type }))] as const);
  await navigator.clipboard.write([new ClipboardItem(Object.fromEntries(parts))]);
}

export async function copyText(made: Promise<string>): Promise<void> {
  try {
    await put({ "text/plain": made });
  } catch {
    // An older browser takes only what is finished.
    await navigator.clipboard.writeText(await made);
  }
}

/** Formatted content, with plain text beside it for programs that know nothing else. */
export async function copyRich(made: Promise<{ html: string; text: string }>): Promise<void> {
  try {
    await put({ "text/html": made.then(({ html }) => html), "text/plain": made.then(({ text }) => text) });
  } catch {
    copyShown((await made).html);
  }
}

/** The old way: the content stands on the page for a moment, is selected and copied. */
function copyShown(html: string): void {
  const holder = document.createElement("div");
  holder.contentEditable = "true";
  holder.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;background:#fff;color:#000";
  holder.innerHTML = html;
  document.body.append(holder);
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(holder);
  selection?.removeAllRanges();
  selection?.addRange(range);
  const ok = document.execCommand("copy");
  selection?.removeAllRanges();
  holder.remove();
  if (!ok) throw new Error("The browser blocked access to the clipboard");
}
