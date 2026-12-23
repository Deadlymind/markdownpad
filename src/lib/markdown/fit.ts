/** Paper and slides do not scroll. Whatever is too large for them is set in smaller type here, by steps anyone can repeat. */

export const STEP = 0.04;
/** Below about a third of its size, type is no longer for reading. */
export const STEPS = 17;
/** A wide table or formula goes down to this share of its size by itself, before the words of a table are broken. */
const SMALLEST = 0.4;

/** The first of `count` steps that fits, found by halving. What fits at one step fits at every later one. */
export function firstFit(count: number, fits: (step: number) => boolean): number {
  let low = 0;
  let high = count - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (fits(middle)) high = middle;
    else low = middle + 1;
  }
  return low;
}

/** Makes tables and formulas as much smaller as it takes for them to be as wide as the text. The stylesheet knows it as `--wide`. */
export function fitWide(root: ParentNode): void {
  for (const wide of root.querySelectorAll<HTMLElement>("table, .md-math-block")) {
    const around = wide.parentElement;
    if (!around || around.closest("table")) continue;
    wide.style.removeProperty("--wide");
    wide.removeAttribute("data-tight");
    const { paddingLeft, paddingRight } = getComputedStyle(around);
    const room = around.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    if (room <= 0) continue;
    // Not everything in a table shrinks with its type, so one step may not be enough.
    for (let share = 1; Math.max(wide.offsetWidth, wide.scrollWidth) > room + 1; ) {
      if (share === SMALLEST) {
        wide.dataset.tight = "";
        break;
      }
      share = Math.max(SMALLEST, Math.floor(((share * room) / Math.max(wide.offsetWidth, wide.scrollWidth)) * 100) / 100);
      wide.style.setProperty("--wide", String(share));
    }
    if (!wide.getAttribute("style")) wide.removeAttribute("style");
  }
}

/** Makes the type on a stage as much smaller as it takes for everything to be on it. What still has no room makes it `data-full`. */
export function fitStage(stage: HTMLElement): void {
  const body = stage.firstElementChild;
  if (!(body instanceof HTMLElement)) return;
  const style = getComputedStyle(stage);
  const room = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const fits = (step: number): boolean => {
    body.style.setProperty("--fit", (1 - step * STEP).toFixed(2));
    return body.offsetHeight <= room && body.scrollWidth <= body.clientWidth + 1;
  };
  body.style.setProperty("--fit", "1");
  fitWide(body);
  stage.toggleAttribute("data-full", !fits(firstFit(STEPS, fits)));
}
