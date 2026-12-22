"use client";

import { Bold, Files, Image as ImageIcon, Italic, Keyboard, Link as LinkIcon, List, ListTodo, Redo2, Undo2 } from "lucide-react";
import { t } from "@/i18n";
import { insertLink, toggleList, toggleWrap } from "@/lib/editor/commands";
import { useLocale } from "@/use-locale";
import { insert } from "./actions";
import { desk, setView, useCell, useSettings } from "./desk";
import { ExportPanel } from "./export-panel";
import { HeadingMenu, InsertMenu, ToolButton } from "./toolbar";
import { views } from "./views";

/** The bar at the bottom of a phone: where to go, and the way out. */
export function Dock() {
  useLocale();
  const { viewMode } = useSettings();
  const drawer = useCell(desk.drawer);
  return (
    <nav className="dock" aria-label={t("View")}>
      <button type="button" className="dock-item" aria-expanded={drawer} onClick={() => desk.drawer.set(true)}>
        <Files size={22} aria-hidden="true" />
        <span>{t("Documents")}</span>
      </button>
      {views.map(({ mode, name, icon: Icon }) =>
        mode === "split" ? null : (
          <button
            key={mode}
            type="button"
            className="dock-item"
            // The split view shows its typed side here.
            aria-pressed={viewMode === mode || (mode === "editor" && viewMode === "split")}
            onClick={() => setView(mode)}
          >
            <Icon size={22} aria-hidden="true" />
            <span>{t(name)}</span>
          </button>
        ),
      )}
      <ExportPanel above className="dock-item dock-export" />
    </nav>
  );
}

/** Takes the place of the dock while the keyboard of the phone is up. */
export function Strip() {
  useLocale();
  return (
    <div className="strip" role="toolbar" aria-label={t("Formatting")}>
      <div className="strip-tools">
        <InsertMenu above bare />
        <HeadingMenu above />
        <ToolButton name="Bold" icon={Bold} onPress={() => void desk.writer.run((state) => toggleWrap(state, "**"))} />
        <ToolButton name="Italic" icon={Italic} onPress={() => void desk.writer.run((state) => toggleWrap(state, "*"))} />
        <ToolButton name="Link" icon={LinkIcon} onPress={() => void desk.writer.run(insertLink)} />
        <ToolButton name="Image" icon={ImageIcon} onPress={() => insert("image")} />
        <ToolButton name="Bulleted list" icon={List} onPress={() => void desk.writer.run((state) => toggleList(state, "bullet"))} />
        <ToolButton name="Task list" icon={ListTodo} onPress={() => void desk.writer.run((state) => toggleList(state, "task"))} />
        <ToolButton name="Undo" icon={Undo2} onPress={() => desk.writer.undo(true)} />
        <ToolButton name="Redo" icon={Redo2} onPress={() => desk.writer.undo(false)} />
      </div>
      <button type="button" className="strip-done" onClick={() => (document.activeElement as HTMLElement | null)?.blur()}>
        <Keyboard size={18} aria-hidden="true" />
        {t("Done")}
      </button>
    </div>
  );
}
