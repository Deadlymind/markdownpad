"use client";

import { Minimize2 } from "lucide-react";
import { useTheme } from "next-themes";
import { type CSSProperties, lazy, Suspense, useEffect, useRef, useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { toast, useIntake, useOffline } from "@/kit";
import { computeStats } from "@/lib/markdown/stats";
import { settingsStore } from "@/lib/settings";
import type { Doc } from "@/lib/storage/doc-store";
import { keepVersions } from "@/lib/storage/history";
import { useLocale } from "@/use-locale";
import { arrive, contents, embedPictures, PICTURES, TEXTS, takeFiles } from "./actions";
import { Ask } from "./ask";
import { desk, showDrawer, useCell, useDoc, useDocs, useNarrow, useSettings, useSides } from "./desk";
import { useDeskCommands } from "./desk-commands";
import { Divider } from "./divider";
import { Dock, Strip } from "./dock";
import { Drawer } from "./drawer";
import { missing } from "./missing";
import { PageSide } from "./page-side";
import { TopBar } from "./top-bar";
import { TypedSide } from "./typed-side";

const { store, history, page, stats, sync, suggestions } = desk;

const Compare = lazy(() => import("./compare").then((part) => ({ default: part.Compare }), missing));
const DeckSide = lazy(() => import("./deck-side").then((part) => ({ default: part.DeckSide }), missing));

/** While someone types, words are counted no more often than this. */
const COUNT_PAUSE = 250;

/** The room where documents are written: the typed side, the line, and the page on the other side of it. */
export function Workspace() {
  const language = useLocale();
  const { ready } = useDocs();
  const doc = useDoc();
  const { quiet, sidebarOpen } = useSettings();
  const narrow = useNarrow();
  const { state: kept } = useOffline();
  useDeskCommands();
  useRoom();

  useEffect(() => {
    page.prepare();
    void arrive();
    // Two tabs with the same document. What both have written goes together. Where that is impossible, one text goes on and the other is kept.
    const clashed = () =>
      toast("This document was changed in another tab, too", {
        id: "clash",
        description: "The other text is kept under Versions.",
        action: { label: "Show versions", onClick: () => showDrawer("versions") },
      });
    const stop = keepVersions(store, history, clashed);
    const replaced = async (mine: Doc) => {
      await history.keep(mine, "before", mine.updatedAt);
      const doc = store.get(mine.id);
      if (doc && (await history.check(doc))) clashed();
    };
    store.listen({
      clash: async (theirs) => {
        await history.keep(theirs, "elsewhere");
        clashed();
      },
      clashed: (id) => {
        if (store.getSnapshot().activeId !== id) return;
        history.again();
        clashed();
      },
      stayed: ({ title }) => toast(t("“{title}” was deleted in another tab", { title }), { id: "stayed", description: "It stays here, because you are writing in it." }),
      replaced: (mine) => void replaced(mine).catch(() => undefined),
    });
    suggestions.onOther(({ id }) => {
      if (id === "toc") return contents;
      if (id === "image") desk.pick.get().picture();
      return null;
    });
    return stop;
  }, []);

  useEffect(() => {
    if (ready) void store.refreshLanguage();
  }, [ready, language]);

  useEffect(() => {
    if (kept !== "ready") return;
    void import("@/lib/markdown/typeface").then(
      ({ keepTypefaces }) => keepTypefaces(),
      () => undefined,
    );
  }, [kept]);

  return (
    <div className="desk" data-quiet={quiet || undefined} data-ready={ready || undefined}>
      <h1 className="unseen">{t("MarkdownPad editor")}</h1>
      {quiet ? <Loud /> : <TopBar doc={doc} />}
      <div className="desk-body">
        {doc ? <Drawer /> : sidebarOpen && !quiet ? <div className="drawer" /> : null}
        <main id="content" className="desk-main">
          {doc ? (
            <Sides doc={doc} />
          ) : (
            <div className="sides opening">
              <p role="status">{t("Opening your documents…")}</p>
            </div>
          )}
        </main>
      </div>
      {doc && narrow && !quiet ? <Foot /> : null}
      <Files />
      <Ask />
    </div>
  );
}

function Sides({ doc }: { doc: Doc }) {
  const language = useLocale();
  const { viewMode, splitRatio, previewTheme, math, mermaid, syncScroll } = useSettings();
  const { resolvedTheme } = useTheme();
  const narrow = useNarrow();
  const shown = useSides();
  const compared = useCell(desk.compared);
  const version = compared?.doc === doc.id ? compared : null;
  const at = narrow ? (shown.typed ? 100 : 0) : viewMode === "editor" ? 100 : viewMode === "preview" ? 0 : splitRatio * 100;

  useEffect(() => {
    page.show({ doc: doc.id, text: doc.content, language, look: previewTheme, dark: resolvedTheme === "dark", math, mermaid });
  }, [doc.id, doc.content, language, previewTheme, resolvedTheme, math, mermaid]);

  // The number follows the text without counting a long one for every key. Another document is counted at once.
  const counted = useRef({ doc: "", next: 0 });
  useEffect(() => {
    const count = () => {
      const start = performance.now();
      stats.set(computeStats(doc.content));
      const end = performance.now();
      counted.current = { doc: doc.id, next: end + COUNT_PAUSE + 4 * (end - start) };
    };
    const { doc: last, next } = counted.current;
    const timer = setTimeout(count, last === doc.id ? Math.max(0, next - performance.now()) : 0);
    return () => clearTimeout(timer);
  }, [doc.id, doc.content]);

  // Every document has a text box of its own, so the two sides are tied together again for each.
  const both = shown.typed && shown.page;
  useEffect(() => (both ? sync.start() : undefined), [both, doc.id]);
  useEffect(() => sync.setOn(syncScroll && both), [syncScroll, both, doc.id]);

  return (
    <div className="sides" style={{ "--at": `${at}%` } as CSSProperties}>
      <div className="side side-typed" hidden={!shown.typed} inert={version !== null}>
        <TypedSide doc={doc} />
      </div>
      {/* Between the two for the keyboard, too. */}
      {narrow ? null : <Divider />}
      {shown.page || shown.deck ? (
        <div className="side side-page" inert={version !== null}>
          <Suspense fallback={null}>{shown.deck ? <DeckSide doc={doc} /> : <PageSide doc={doc} />}</Suspense>
        </div>
      ) : null}
      {version ? (
        <Suspense fallback={null}>
          <Compare version={version} text={doc.content} />
        </Suspense>
      ) : null}
    </div>
  );
}

/** The way back to the controls, for whoever has sent them away. */
function Loud() {
  useLocale();
  return (
    <button type="button" className="loud icon" aria-label={t("Show the controls")} data-tip={`${t("Show the controls")}\tEsc`} onClick={() => settingsStore.turn("quiet", false)}>
      <Minimize2 size={19} aria-hidden="true" />
    </button>
  );
}

const watchFocus = (changed: () => void) => {
  document.addEventListener("focusin", changed);
  document.addEventListener("focusout", changed);
  return () => {
    document.removeEventListener("focusin", changed);
    document.removeEventListener("focusout", changed);
  };
};
const isTyping = () => document.activeElement instanceof HTMLTextAreaElement && document.activeElement.dataset.document !== undefined;

/** The bottom of a phone: where to go, or, while someone types, the signs. */
function Foot() {
  const typing = useSyncExternalStore(watchFocus, isTyping, () => false);
  return typing ? <Strip /> : <Dock />;
}

/** Takes in files, from wherever they come. */
function Files() {
  useLocale();
  const picture = useRef<HTMLInputElement>(null);
  const { pick, field } = useIntake({
    accept: `${PICTURES},${TEXTS}`,
    multiple: true,
    onFiles: (files) => void takeFiles(files),
    dropText: t("Drop it here. Text opens as a document, pictures go where the cursor is."),
  });
  useEffect(() => desk.pick.set({ files: pick, picture: () => picture.current?.click() }), [pick]);
  return (
    <>
      {field}
      <input
        ref={picture}
        type="file"
        hidden
        accept={PICTURES}
        multiple
        onChange={(event) => {
          const files = [...(event.currentTarget.files ?? [])];
          event.currentTarget.value = "";
          void embedPictures(files);
        }}
      />
    </>
  );
}

/** Where the keyboard of a phone lies over the page instead of making it smaller, the desk makes itself smaller. */
function useRoom(): void {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const { style } = document.documentElement;
    const forget = () => {
      style.removeProperty("--room");
      style.removeProperty("--shift");
    };
    const measure = () => {
      // Pinched in, the window shows a part of the desk. That is not a keyboard.
      if (view.scale !== 1 || window.innerHeight - view.height < 80) {
        forget();
        return;
      }
      style.setProperty("--room", `${view.height}px`);
      style.setProperty("--shift", `${view.offsetTop}px`);
    };
    view.addEventListener("resize", measure);
    view.addEventListener("scroll", measure);
    return () => {
      view.removeEventListener("resize", measure);
      view.removeEventListener("scroll", measure);
      forget();
    };
  }, []);
}
