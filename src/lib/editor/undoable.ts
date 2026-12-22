import { applyEdit, type Edit } from "./commands";
import { kindOf, type Span, Steps } from "./steps";

const spanOf = ({ selectionStart, selectionEnd }: HTMLTextAreaElement): Span => ({ start: selectionStart, end: selectionEnd });

/** A text box with steps to undo, whatever changes it: the keys, the clipboard, a command, or the menu of the browser. */
export class Undoable {
  private before: Span;

  constructor(
    private readonly area: HTMLTextAreaElement,
    /** The text is where the last step before, or after, had left it. */
    private readonly landed: () => void,
    public steps: Steps = new Steps(area.value),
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
    const kind = event instanceof InputEvent ? kindOf(event.inputType) : "other";
    this.steps.record(this.area.value, kind, this.before, spanOf(this.area), event.timeStamp);
  };

  /** Another text is in the box, and nothing leads back to the one before. */
  forget(): void {
    this.steps = new Steps(this.area.value);
  }

  /** Changes the text, as a step of its own. */
  put(edit: Edit): void {
    const { value } = this.area;
    const next = value.slice(0, edit.from) + edit.insert + value.slice(edit.to);
    this.steps.record(next, "other", spanOf(this.area), { start: edit.selStart, end: edit.selEnd }, performance.now());
    applyEdit(this.area, edit);
  }

  /** Takes the last step back, or makes it again. */
  go(forward: boolean): void {
    const edit = forward ? this.steps.redo() : this.steps.undo();
    if (!edit) return;
    applyEdit(this.area, edit);
    this.landed();
  }
}
