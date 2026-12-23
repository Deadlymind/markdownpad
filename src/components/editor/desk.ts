import { useSyncExternalStore } from "react";
import { Cell, useCell } from "@/lib/cell";
import { Finder } from "@/lib/editor/finder";
import { PageView } from "@/lib/editor/page";
import { Suggestions } from "@/lib/editor/suggestions";
import { Sync } from "@/lib/editor/sync";
import { Writer } from "@/lib/editor/writer";
import { computeStats, type TextStats } from "@/lib/markdown/stats";
import { type Settings, settingsStore, type SidebarTab, type ViewMode } from "@/lib/settings";
import { type Doc, type DocState, getDocStore } from "@/lib/storage/doc-store";
import { getHistory, type Version } from "@/lib/storage/history";

/** A question with one line as its answer: a name, a folder. */
export type Question = {
  title: string;
  label: string;
  value: string;
  /** What the button says. */
  action: string;
  note?: string;
  /** Answers given before, to choose from. */
  known?: readonly string[];
  /** An empty answer means something too. */
  empty?: boolean;
  answer: (text: string) => void;
};

/**
 * What lies on the desk: the documents and the parts of the editor that are not React. There is one
 * desk for as long as the page is open, so going from one view to another loses nothing.
 */
const store = getDocStore();
const history = getHistory();
history.onKept((content) => store.images.hold(content));
const writer = new Writer();
const page = new PageView(store.images);

export const desk = {
  store,
  history,
  writer,
  page,
  sync: new Sync(writer, page),
  finder: new Finder(writer),
  suggestions: new Suggestions(writer),
  /** Words, characters and minutes, counted a moment after the last key. */
  stats: new Cell<TextStats>(computeStats("", "en")),
  /** The drawer, where it lies over the text instead of beside it. */
  drawer: new Cell(false),
  /** The earlier version that is held against the text. */
  compared: new Cell<Version | null>(null),
  question: new Cell<Question | null>(null),
  /** The slide that is shown full screen. */
  showing: new Cell<number | null>(null),
  /** Asks the device for a picture, or for files. Set by the workspace. */
  pick: new Cell<{ files: () => void; picture: () => void }>({ files: () => undefined, picture: () => undefined }),
};

export const useDocs = (): DocState => useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
export const useSettings = (): Settings => useSyncExternalStore(settingsStore.subscribe, settingsStore.getSnapshot, settingsStore.getServerSnapshot);

export function useDoc(): Doc | undefined {
  const { docs, activeId } = useDocs();
  return docs.find(({ id }) => id === activeId);
}

/** One side at a time, controls at the bottom. */
const NARROW = "(max-width: 760px)";
/** The drawer lies over the text. */
const TIGHT = "(max-width: 1099px)";

const watching = (query: string) => (changed: () => void) => {
  const list = matchMedia(query);
  list.addEventListener("change", changed);
  return () => list.removeEventListener("change", changed);
};
const watchNarrow = watching(NARROW);
const watchTight = watching(TIGHT);
const isNarrow = () => matchMedia(NARROW).matches;
const isTight = () => matchMedia(TIGHT).matches;
/** What is built into the page is meant for a wide window. */
const wide = () => false;
export const useNarrow = () => useSyncExternalStore(watchNarrow, isNarrow, wide);
export const useTight = () => useSyncExternalStore(watchTight, isTight, wide);

export type Sides = { typed: boolean; page: boolean; deck: boolean };

/** Which sides are on screen. A narrow one has no room for two. */
function sidesOf(mode: ViewMode, one: boolean): Sides {
  return {
    typed: mode === "editor" || mode === "split" || (mode === "slides" && !one),
    page: mode === "preview" || (mode === "split" && !one),
    deck: mode === "slides",
  };
}

export function useSides(): Sides {
  return sidesOf(useSettings().viewMode, useNarrow());
}

/** True while the typed side is on screen. */
export const typedShows = (): boolean => sidesOf(settingsStore.getSnapshot().viewMode, isNarrow()).typed;

export function setView(viewMode: ViewMode): void {
  // The side that was read last keeps its place, and the other one comes to it.
  const leader = settingsStore.getSnapshot().viewMode === "preview" ? "page" : "typed";
  settingsStore.update({ viewMode });
  desk.compared.set(null);
  desk.sync.use(leader);
  if (!sidesOf(viewMode, isNarrow()).typed || matchMedia("(pointer: coarse)").matches) return;
  requestAnimationFrame(() => {
    writer.focus();
    desk.sync.use(leader);
  });
}

/** Shows the typed side if it is not there, and calls back once it is. */
export function withTyped(then: () => void): void {
  desk.compared.set(null);
  if (typedShows()) {
    requestAnimationFrame(then);
    return;
  }
  settingsStore.update({ viewMode: isNarrow() ? "editor" : "split" });
  requestAnimationFrame(() => requestAnimationFrame(then));
}

export function showDrawer(tab: SidebarTab): void {
  settingsStore.update({ sidebarTab: tab, quiet: false });
  if (isTight()) desk.drawer.set(true);
  else settingsStore.update({ sidebarOpen: true });
}

export function toggleDrawer(): void {
  if (isTight()) desk.drawer.set(!desk.drawer.get());
  else settingsStore.update({ sidebarOpen: !settingsStore.getSnapshot().sidebarOpen, quiet: false });
}

/** Closes the drawer where it covers the text, after something in it was chosen. */
export const closeDrawer = (): void => desk.drawer.set(false);

export { useCell };
