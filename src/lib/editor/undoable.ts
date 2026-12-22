import type { Edit } from "./commands";
import { kindOf, type Span, Steps } from "./steps";

/** Longer texts are put in at once. The other way, browsers set them line by line, and that can take seconds. */
const MUCH = 2000;

const spanOf = ({ selectionStart, selectionEnd }: HTMLTextAreaElement): Span => ({ start: selectionStart, end: selectionEnd });

/** A text box with steps to undo, whatever changes it: the keys, the clipboard, a command, or the menu of the browser. */
export class Undoable {
  private before: Span;
  private busy = false;

  constructor(
    private readonly area: HTMLTextAreaElement,
    /** The text is where the last step before, or after, had left it. */
    private readonly landed: () => void,
    readonly steps: Steps = new Steps(area.value),
  ) {
    this.before = spanOf(area);
    area.addEventListener("keydown", this.pressed);
    area.addEventListener("beforeinput", this.announced);
    area.addEventListener("input", this.happened);
  }

  stop(): void {
    this.area.removeEventListener("keydown", this.pressed);
    this.area.removeEventListener("beforeinput", this.announced);
    this.area.removeEventListener("input", this.happened);
  }

  private readonly pressed = (event: KeyboardEvent) => {
    // On a Mac, Control and Y bring back what was cut off, and Command and Y belong to the browser.
    if (event.altKey || event.isComposing || !(event.metaKey || event.ctrlKey)) return;
    const key = event.key.toLowerCase();
    const forward = event.shiftKey ? key === "z" : key === "y" && !event.metaKey && !navigator.platform.startsWith("Mac");
    if (!forward && (event.shiftKey || key !== "z")) return;
    event.preventDefault();
    this.go(forward);
  };

  private readonly announced = (event: InputEvent) => {
    this.before = spanOf(this.area);
    if (event.inputType !== "historyUndo" && event.inputType !== "historyRedo") return;
    event.preventDefault();
    this.go(event.inputType === "historyRedo");
  };

  private readonly happened = (event: Event) => {
    if (this.busy) {
      event.stopImmediatePropagation();
      return;
    }
    const kind = event instanceof InputEvent ? kindOf(event.inputType) : "other";
    this.steps.record(this.area.value, kind, this.before, spanOf(this.area), event.timeStamp);
  };

  /** Another text has been put into the box from outside. */
  take(): void {
    this.steps.take(this.area.value, spanOf(this.area), performance.now());
  }

  /** Changes the text, as a step of its own. */
  put(edit: Edit): void {
    const { value } = this.area;
    const next = value.slice(0, edit.from) + edit.insert + value.slice(edit.to);
    this.steps.record(next, "other", spanOf(this.area), { start: edit.selStart, end: edit.selEnd }, performance.now());
    this.apply(edit);
  }

  /** Takes the last step back, or makes it again. */
  go(forward: boolean): void {
    const edit = forward ? this.steps.redo() : this.steps.undo();
    if (!edit) return;
    this.apply(edit);
    this.landed();
  }

  /**
   * Where the focus is, `execCommand` does it the way a key would: a word that a phone is still
   * putting together is finished first, and the marks of the spelling check stay. Everywhere else
   * the text is set directly. The browser may report one edit as several changes, line by line;
   * the others hear of it once, when it is done.
   */
  private apply({ from, to, insert, selStart, selEnd }: Edit): void {
    const { area } = this;
    const before = area.value;
    this.busy = true;
    area.setSelectionRange(from, to);
    let done = from === to && insert === "";
    if (!done && insert.length < MUCH && document.activeElement === area) {
      try {
        done = insert === "" ? document.execCommand("delete") : document.execCommand("insertText", false, insert);
      } catch {
        done = false;
      }
    }
    if (!done) area.setRangeText(insert, from, to, "end");
    area.setSelectionRange(selStart, selEnd);
    this.busy = false;
    if (area.value !== before) area.dispatchEvent(new Event("input", { bubbles: true }));
  }
}
