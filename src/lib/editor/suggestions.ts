import { Cell } from "@/lib/cell";
import { type Block, choose, findBlocks, type Slash, slashAt } from "./blocks";
import type { Edit, EditorState } from "./commands";
import type { Writer } from "./writer";

type Text = Pick<Writer, "state" | "run">;

export type Offer = { slash: Slash; blocks: readonly Block[]; at: number };

/** The list that opens on a slash at the start of a line, and is steered from the text box. */
export class Suggestions {
  readonly offer = new Cell<Offer | null>(null);
  private readonly writer: Text;
  /** Where a slash stands that was sent away with Escape. */
  private refused = -1;
  /** Blocks that need more than the text, such as a picture. */
  private other: (block: Block) => ((state: EditorState) => Edit | null) | null = () => null;

  constructor(writer: Text) {
    this.writer = writer;
  }

  onOther(other: (block: Block) => ((state: EditorState) => Edit | null) | null): void {
    this.other = other;
  }

  /** Looks at what stands in front of the caret. */
  look(): void {
    const { value, start, end } = this.writer.state();
    const slash = start === end ? slashAt(value, start) : null;
    if (!slash) this.refused = -1;
    const blocks = slash && slash.from !== this.refused ? findBlocks(slash.query) : [];
    if (!slash || blocks.length === 0) {
      this.offer.set(null);
      return;
    }
    const before = this.offer.get();
    if (before && before.slash.from === slash.from && before.slash.query === slash.query) return;
    this.offer.set({ slash, blocks, at: 0 });
  }

  /** Returns whether the key was for the list. */
  key(name: string): boolean {
    const offer = this.offer.get();
    if (!offer) return false;
    const count = offer.blocks.length;
    if (name === "ArrowDown" || name === "ArrowUp") this.offer.set({ ...offer, at: (offer.at + (name === "ArrowDown" ? 1 : -1) + count) % count });
    else if (name === "Enter" || name === "Tab") this.pick(offer.at);
    else if (name === "Escape") this.close();
    else return false;
    return true;
  }

  point(at: number): void {
    const offer = this.offer.get();
    if (offer && offer.at !== at) this.offer.set({ ...offer, at });
  }

  pick(at: number): void {
    const offer = this.offer.get();
    const block = offer?.blocks[at];
    if (!offer || !block) return;
    this.offer.set(null);
    const make = block.make ?? this.other(block);
    // Where there is nothing to put in, the slash still goes.
    const nothing = ({ start }: EditorState): Edit => ({ from: start, to: start, insert: "", selStart: start, selEnd: start });
    this.writer.run((state) => choose(state, offer.slash, (bare) => make?.(bare) ?? nothing(bare), make !== null && block.alone));
  }

  close(): void {
    const offer = this.offer.get();
    if (!offer) return;
    this.refused = offer.slash.from;
    this.offer.set(null);
  }
}
