import { t } from "@/i18n";
import { type Command, showPanel, useCommands } from "@/kit";
import { useKitText } from "@/kit/i18n";
import { blocks } from "@/lib/editor/blocks";
import { type Edit, type EditorState, moveLines, setHeading } from "@/lib/editor/commands";
import { addColumn, addRow, removeColumn, removeRow, tidyTable } from "@/lib/editor/table";
import { settingsStore } from "@/lib/settings";
import { isOwn } from "@/lib/storage/doc-store";
import { templates } from "@/lib/templates";
import { insert, keepVersion, moveDocument, newDocument, openSample, removeDocument, renameDocument, write } from "./actions";
import { desk, setView, showDrawer, toggleDrawer, useDocs, useSettings, useSides, withTyped } from "./desk";
import { leave, leaveAll, type Way } from "./exports";
import { lines, marks } from "./toolbar";
import { altWorks, views } from "./views";

const ways: readonly { way: Way; name: string; keys?: string; also: string }[] = [
  { way: "markdown", name: "Download Markdown", also: "save md file" },
  { way: "html", name: "Download HTML", also: "web page standalone" },
  { way: "slides", name: "Download slides", also: "presentation deck html" },
  { way: "print", name: "PDF or print…", keys: "mod+p", also: "paper" },
  { way: "rich", name: "Copy as rich text", also: "word email google docs clipboard" },
  { way: "source", name: "Copy HTML source", also: "code clipboard" },
  { way: "plain", name: "Copy the Markdown", also: "text clipboard" },
];

/** Everything the editor can do, for the keyboard, the command palette and the sheet of shortcuts. */
export function useDeskCommands(): void {
  const { ready, activeId, docs } = useDocs();
  const { viewMode, focusParagraph, typewriter, quiet } = useSettings();
  const { typed } = useSides();
  const kit = useKitText();
  const alt = ready && altWorks();
  const doing = (run: (state: EditorState) => Edit | null) => () => write(run);
  const text = t("Text");
  const view = t("View");
  const papers = t("Documents");
  const table = t("Table");
  const out = t("Export");
  const looks = views.map(({ mode, name, keys }) => ({ id: `view-${mode}`, title: t(name), group: view, keys: alt ? keys : undefined, whileWriting: true, run: () => setView(mode) }));

  const commands: Command[] = [
    ...marks.map(({ id, name, keys, run }) => ({ id, title: t(name), group: text, keys, run: doing(run) })),
    ...[1, 2, 3, 4, 5, 6].map((level) => ({ id: `heading-${level}`, title: t("Heading {level}", { level }), group: text, keys: `mod+alt+${level}`, run: doing((state) => setHeading(state, level)) })),
    ...lines.map(({ id, name, keys, run }) => ({ id, title: t(name), group: text, keys, run: doing(run) })),
    { id: "line-up", title: t("Move the line up"), group: text, keys: "alt+up", run: doing((state) => moveLines(state, true)) },
    { id: "line-down", title: t("Move the line down"), group: text, keys: "alt+down", run: doing((state) => moveLines(state, false)) },
    ...blocks.map(({ id, title }) => ({ id: `insert-${id}`, title: t("Insert: {block}", { block: t(title) }), run: () => insert(id) })),
    // On the finished page, the browser's own search does the work.
    { id: "find", title: t("Find"), group: text, keys: typed ? "mod+f" : undefined, run: () => withTyped(() => desk.finder.open()) },
    { id: "replace", title: t("Find and replace"), group: text, keys: ["mod+h", "mod+alt+f"], run: () => withTyped(() => desk.finder.open(true)) },
    // The text box takes care of these two by itself.
    { id: "undo", title: t("Undo"), group: text, keys: "mod+z", whileWriting: false, run: () => withTyped(() => desk.writer.undo()) },
    { id: "redo", title: t("Redo"), group: text, keys: ["mod+shift+z", "mod+y"], whileWriting: false, run: () => withTyped(() => desk.writer.redo()) },

    // In the order of their keys.
    ...looks.slice(0, 3),
    { id: "quiet", title: quiet ? t("Show the controls") : t("Distraction-free"), group: view, keys: [...(alt ? ["alt+4"] : []), ...(quiet ? ["esc"] : [])], whileWriting: true, also: "zen focus full", run: () => settingsStore.turn("quiet") },
    ...looks.slice(3),
    { id: "focus-mode", title: focusParagraph ? t("Light the whole text again") : t("Dim everything but the paragraph"), group: view, also: "focus mode", run: () => settingsStore.turn("focusParagraph") },
    { id: "typewriter", title: typewriter ? t("Let the caret move again") : t("Keep the line I write in the middle"), group: view, also: "typewriter mode scroll", run: () => settingsStore.turn("typewriter") },
    { id: "sync", title: t("Synchronised scrolling"), group: view, run: () => settingsStore.turn("syncScroll") },
    {
      id: "show",
      title: t("Show the slides full screen"),
      group: view,
      also: "present presentation",
      run: () => {
        if (viewMode !== "slides") setView("slides");
        desk.showing.set(0);
      },
    },

    { id: "new", title: t("New document"), group: papers, run: () => void newDocument() },
    ...templates.map(({ id, title, make }) => ({ id: `new-${id}`, title: t("New document: {template}", { template: t(title) }), run: () => void newDocument({ content: make() }) })),
    { id: "open", title: t("Open a file"), group: papers, keys: "mod+o", also: "import load", run: () => desk.pick.get().files() },
    { id: "keep", title: t("Keep a version"), group: papers, keys: "mod+s", also: "save", run: () => void keepVersion() },
    { id: "documents", title: t("Documents"), group: papers, run: () => showDrawer("documents") },
    { id: "outline", title: t("Outline"), group: papers, also: "headings contents", run: () => showDrawer("outline") },
    { id: "versions", title: t("Versions"), group: papers, also: "history compare restore", run: () => showDrawer("versions") },
    { id: "drawer", title: t("Show or hide the drawer"), run: toggleDrawer },
    { id: "rename", title: t("Rename"), group: papers, when: activeId !== null, run: () => activeId && renameDocument(activeId) },
    { id: "duplicate", title: t("Duplicate"), when: activeId !== null, run: () => activeId && void desk.store.duplicate(activeId) },
    { id: "move", title: t("Move to a folder"), when: activeId !== null, run: () => activeId && moveDocument(activeId) },
    { id: "delete", title: t("Delete this document"), when: activeId !== null, run: () => activeId && void removeDocument(activeId) },
    { id: "sample", title: t("Open the sample document"), run: () => void openSample() },

    { id: "row-add", title: t("Add a row below"), group: table, run: doing(addRow) },
    { id: "column-add", title: t("Add a column"), group: table, run: doing(addColumn) },
    { id: "row-remove", title: t("Remove the row"), group: table, run: doing(removeRow) },
    { id: "column-remove", title: t("Remove the column"), group: table, run: doing(removeColumn) },
    { id: "table-tidy", title: t("Line up the columns"), group: table, run: doing(tidyTable) },

    ...ways.map(({ way, name, keys, also }) => ({ id: `export-${way}`, title: t(name), group: out, keys, also, run: () => void leave(way) })),
    { id: "export-all", title: t("Download all documents"), when: docs.some(isOwn), also: "zip backup archive", run: () => void leaveAll() },
    { id: "help", title: t("Keyboard shortcuts"), run: () => showPanel("keys") },
    // For the sheet of shortcuts, which knows this key only as Ctrl+K.
    { id: "commands", title: kit("Search or run a command"), group: view, keys: "mod+shift+p", whileWriting: true, onlyKeys: true, run: () => showPanel("palette") },
  ];
  useCommands(ready ? commands : []);
}
