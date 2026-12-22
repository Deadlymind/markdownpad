/**
 * Brings a finished page up to date without setting it anew. Only the blocks that changed are
 * replaced, so pictures do not flicker, an opened section stays open, a selection survives and a
 * long document stays quick.
 */

/** The pristine HTML of every block, from before formulas and diagrams were drawn into it. */
const known = new WeakMap<HTMLElement, string[]>();

const isBlank = (node: ChildNode) => node.nodeType === Node.TEXT_NODE && !node.textContent?.trim();
/** What a block says, whatever line it stands on. */
const keyOf = (node: ChildNode): string => (node instanceof Element ? node.outerHTML.replace(/ data-line="\d+"/g, "") : `${node.nodeType}:${node.textContent}`);

/** The document has its own title, and the page around it already has a first-level heading. */
export function lowerTitles(root: ParentNode): void {
  for (const title of root.querySelectorAll("h1")) {
    const stand = document.createElement("div");
    for (const { name, value } of title.attributes) stand.setAttribute(name, value);
    stand.classList.add("md-h1");
    stand.setAttribute("role", "heading");
    stand.setAttribute("aria-level", "1");
    stand.append(...title.childNodes);
    title.replaceWith(stand);
  }
}

/** The same block a few lines further down: only the numbers of its lines are different. */
function renumber(old: ChildNode, now: ChildNode): void {
  if (!(old instanceof HTMLElement) || !(now instanceof HTMLElement)) return;
  const lines = (block: HTMLElement) => [...(block.hasAttribute("data-line") ? [block] : []), ...block.querySelectorAll<HTMLElement>("[data-line]")];
  const next = lines(now);
  lines(old).forEach((element, index) => {
    const line = next[index]?.dataset.line;
    if (line !== undefined) element.dataset.line = line;
  });
}

/** Shows `html`, which has to be sanitised. With `fresh`, every block is made again. */
export function patch(root: HTMLElement, html: string, fresh = false): void {
  const template = document.createElement("template");
  template.innerHTML = html;
  lowerTitles(template.content);
  const next = [...template.content.childNodes].filter((node) => !isBlank(node));
  const keys = next.map(keyOf);
  const before = known.get(root);
  const old = [...root.childNodes];
  known.set(root, keys);
  if (fresh || !before || before.length !== old.length) {
    root.replaceChildren(...next);
    return;
  }

  let head = 0;
  const most = Math.min(before.length, keys.length);
  while (head < most && before[head] === keys[head]) head++;
  let tail = 0;
  while (tail < most - head && before[before.length - 1 - tail] === keys[keys.length - 1 - tail]) tail++;
  for (let i = 0; i < head; i++) renumber(old[i], next[i]);
  for (let i = 1; i <= tail; i++) renumber(old[old.length - i], next[next.length - i]);
  for (const node of old.slice(head, old.length - tail)) node.remove();
  const rest = old[old.length - tail] ?? null;
  for (const node of next.slice(head, next.length - tail)) root.insertBefore(node, tail > 0 ? rest : null);
  // A click ticks a box before the text says so. If the text went back in the meantime, so does the box.
  for (const box of root.querySelectorAll<HTMLInputElement>("input[type=checkbox]")) if (box.checked !== box.defaultChecked) box.checked = box.defaultChecked;
}
