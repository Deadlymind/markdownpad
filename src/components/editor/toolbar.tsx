"use client";

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Heading,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  ListTodo,
  type LucideIcon,
  Pilcrow,
  Plus,
  Quote,
  Redo2,
  Search,
  Strikethrough,
  Table2,
  TableColumnsSplit,
  TableRowsSplit,
  TextCursorInput,
  Undo2,
} from "lucide-react";
import type { ReactNode } from "react";
import { t } from "@/i18n";
import { printed, useApple } from "@/kit";
import { blocks } from "@/lib/editor/blocks";
import { type Edit, type EditorState, insertLink, setHeading, toggleList, toggleQuote, toggleWrap } from "@/lib/editor/commands";
import { type Align, addColumn, addRow, alignColumn, moveColumn, moveRow, removeColumn, removeRow, type Table, tableAt, tidyTable } from "@/lib/editor/table";
import { settingsStore } from "@/lib/settings";
import { useLocale } from "@/use-locale";
import { Menu, MenuItem, MenuLine } from "../ui/menu";
import { insert } from "./actions";
import { desk, useCell, useSettings } from "./desk";

export type Tool = { id: string; name: string; icon: LucideIcon; keys?: string; run: (state: EditorState) => Edit | null };

export const marks: readonly Tool[] = [
  { id: "bold", name: "Bold", icon: Bold, keys: "mod+b", run: (state) => toggleWrap(state, "**") },
  { id: "italic", name: "Italic", icon: Italic, keys: "mod+i", run: (state) => toggleWrap(state, "*") },
  { id: "strike", name: "Strikethrough", icon: Strikethrough, keys: "mod+shift+x", run: (state) => toggleWrap(state, "~~") },
  { id: "code", name: "Inline code", icon: Code, keys: "mod+e", run: (state) => toggleWrap(state, "`") },
  { id: "link", name: "Link", icon: LinkIcon, keys: "mod+k", run: insertLink },
];
export const lines: readonly Tool[] = [
  { id: "bullet", name: "Bulleted list", icon: List, keys: "mod+shift+8", run: (state) => toggleList(state, "bullet") },
  { id: "ordered", name: "Numbered list", icon: ListOrdered, keys: "mod+shift+7", run: (state) => toggleList(state, "ordered") },
  { id: "task", name: "Task list", icon: ListTodo, keys: "mod+shift+9", run: (state) => toggleList(state, "task") },
  { id: "quote", name: "Quote", icon: Quote, keys: "mod+shift+.", run: toggleQuote },
];
const sides: readonly { align: Align; name: string; icon: LucideIcon }[] = [
  { align: "left", name: "Align left", icon: AlignLeft },
  { align: "center", name: "Centre", icon: AlignCenter },
  { align: "right", name: "Align right", icon: AlignRight },
];

/** What a tip says: the name, and the keys as this device calls them. */
export function useTip(): (name: string, keys?: string) => string {
  const apple = useApple();
  return (name, keys) => (keys ? `${name}\t${printed(keys, apple).join(" ")}` : name);
}

type ToolButtonProps = {
  name: string;
  icon: LucideIcon;
  keys?: string;
  pressed?: boolean;
  /** Why it has nothing to do now. */
  blocked?: string;
  className?: string;
  onPress: () => void;
};

/** A button that acts on the text without taking the focus from it, so that a phone keeps its keyboard. */
export function ToolButton({ name, icon: Icon, keys, pressed, blocked, className = "", onPress }: ToolButtonProps) {
  const said = t(name);
  const tip = useTip();
  return (
    // eslint-disable-next-line jsx-a11y/role-supports-aria-props -- every role may have a description since ARIA 1.3
    <button
      type="button"
      className={`icon ${className}`}
      aria-label={said}
      aria-pressed={pressed}
      aria-disabled={blocked ? true : undefined}
      aria-description={blocked}
      data-tip={blocked ?? tip(said, keys)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={blocked ? undefined : onPress}
    >
      <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
    </button>
  );
}

/** Back and forward through what was written. */
export function StepButtons() {
  const { writer } = desk;
  const canUndo = useCell(writer.canUndo);
  const canRedo = useCell(writer.canRedo);
  return (
    <>
      <ToolButton name="Undo" icon={Undo2} keys="mod+z" className="undo" blocked={canUndo ? undefined : t("There is nothing to undo.")} onPress={() => writer.undo()} />
      <ToolButton name="Redo" icon={Redo2} keys="mod+shift+z" className="undo" blocked={canRedo ? undefined : t("There is nothing to redo.")} onPress={() => writer.redo()} />
    </>
  );
}

const apply = (run: (state: EditorState) => Edit | null) => () => void desk.writer.run(run);

export function HeadingMenu({ above }: { above?: boolean }) {
  return (
    <Menu calm above={above} label={t("Heading")} tip={t("Heading")} className="icon" face={<Heading size={18} strokeWidth={1.9} aria-hidden="true" />}>
      {[1, 2, 3, 4, 5, 6].map((level) => (
        <MenuItem key={level} icon={<Sign>{"#".repeat(level)}</Sign>} keys={`mod+alt+${level}`} onPick={apply((state) => setHeading(state, level))}>
          {t("Heading {level}", { level })}
        </MenuItem>
      ))}
    </Menu>
  );
}

const Sign = ({ children }: { children: ReactNode }) => (
  <span className="block-sign" translate="no">
    {children}
  </span>
);

/** The same blocks the slash offers. */
export function InsertMenu({ above, bare }: { above?: boolean; bare?: boolean }) {
  return (
    <Menu
      calm
      above={above}
      label={t("Insert")}
      tip={bare ? t("Insert") : undefined}
      className={bare ? "icon" : "insert"}
      menuClass="suggestions"
      face={
        <>
          <Plus size={18} strokeWidth={1.9} aria-hidden="true" />
          {bare ? null : t("Insert")}
        </>
      }
    >
      {blocks.map(({ id, sign, title }) => (
        <MenuItem key={id} icon={<Sign>{sign}</Sign>} onPick={() => insert(id)}>
          {t(title)}
        </MenuItem>
      ))}
      <p className="menu-title">{t("Or type a slash at the start of a line.")}</p>
    </Menu>
  );
}

function TableTools({ table }: { table: Table }) {
  const align = table.align[table.column];
  return (
    <div className="tools" role="group" aria-label={t("Table")}>
      <ToolButton name="Add a row below" icon={TableRowsSplit} onPress={apply(addRow)} />
      <ToolButton name="Add a column" icon={TableColumnsSplit} onPress={apply(addColumn)} />
      <span className="tools-line w2" />
      {sides.map((side) => (
        <ToolButton key={side.align} name={side.name} icon={side.icon} className="w2" pressed={align === side.align} onPress={apply(alignColumn(side.align))} />
      ))}
      <Menu
        calm
        label={t("Table")}
        className="insert"
        face={
          <>
            <Table2 size={18} strokeWidth={1.9} aria-hidden="true" />
            <span className="w3">{t("Table")}</span>
          </>
        }
      >
        {sides.map((side) => (
          <MenuItem key={side.align} checked={align === side.align} radio onPick={apply(alignColumn(side.align))}>
            {t(side.name)}
          </MenuItem>
        ))}
        <MenuLine />
        <MenuItem onPick={apply(moveRow(true))} keys="alt+up" blocked={table.row < 2 ? t("There is no row above to change places with.") : undefined}>
          {t("Move the row up")}
        </MenuItem>
        <MenuItem onPick={apply(moveRow(false))} keys="alt+down" blocked={table.row === 0 ? t("The heading row stays at the top.") : table.row === table.rows.length - 1 ? t("This is the last row.") : undefined}>
          {t("Move the row down")}
        </MenuItem>
        <MenuItem onPick={apply(moveColumn(true))} blocked={table.column === 0 ? t("This is the first column.") : undefined}>
          {t("Move the column back")}
        </MenuItem>
        <MenuItem onPick={apply(moveColumn(false))} blocked={table.column === table.align.length - 1 ? t("This is the last column.") : undefined}>
          {t("Move the column on")}
        </MenuItem>
        <MenuItem onPick={apply(tidyTable)}>{t("Line up the columns")}</MenuItem>
        <MenuLine />
        <MenuItem tone="bad" onPick={apply(removeRow)} blocked={table.row === 0 ? t("A table keeps its heading row.") : undefined}>
          {t("Remove the row")}
        </MenuItem>
        <MenuItem tone="bad" onPick={apply(removeColumn)} blocked={table.align.length === 1 ? t("A table keeps at least one column.") : undefined}>
          {t("Remove the column")}
        </MenuItem>
      </Menu>
    </div>
  );
}

/** The table around the caret, if there is one. */
function useTable(): Table | null {
  const { start } = useCell(desk.writer.caret);
  // The caret also moves when a table is changed, so this is never old.
  return tableAt(desk.writer.state().value, start);
}

export function Toolbar() {
  useLocale();
  const { focusParagraph, typewriter } = useSettings();
  const table = useTable();
  return (
    <div className="toolbar" role="toolbar" aria-label={t("Formatting")}>
      <div className="tools">
        <HeadingMenu />
        {marks.map(({ run, id, ...tool }) => (
          <ToolButton key={id} {...tool} className={id === "strike" || id === "code" ? "w1" : ""} onPress={apply(run)} />
        ))}
        <ToolButton name="Image" icon={ImageIcon} className="w1" onPress={() => insert("image")} />
      </div>
      <span className="tools-line" />
      {table ? (
        <TableTools table={table} />
      ) : (
        <div className="tools">
          {lines.map(({ run, id, ...tool }) => (
            <ToolButton key={id} {...tool} className={id === "quote" ? "w1" : "w2"} onPress={apply(run)} />
          ))}
          <InsertMenu />
        </div>
      )}
      <div className="tools tools-end">
        <StepButtons />
        <ToolButton name="Dim everything but the paragraph" icon={Pilcrow} className="w3" pressed={focusParagraph} onPress={() => settingsStore.turn("focusParagraph")} />
        <ToolButton name="Keep the line I write in the middle" icon={TextCursorInput} className="w3" pressed={typewriter} onPress={() => settingsStore.turn("typewriter")} />
        <ToolButton name="Find and replace" icon={Search} keys="mod+f" onPress={() => desk.finder.open()} />
      </div>
    </div>
  );
}
