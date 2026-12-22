"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type ClipboardEvent, type DragEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import { rtl, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { CheckCircle2, FileUp, Minimize2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  insertBlock,
  insertCodeBlock,
  insertLink,
  insertTable,
  setHeading,
  toggleList,
  toggleQuote,
  toggleTaskAtLine,
  toggleWrap,
  type Edit,
  type EditorState,
} from "@/lib/editor/commands";
import { findMatches, replaceAll, replacementFor, type FindResult } from "@/lib/editor/find";
import { loadHighlighter, renderMarkdown, type Heading } from "@/lib/markdown/engine";
import { buildStandaloneHtml, clipboardHtml, copyRich, copyText, downloadText, exportMarkdown, importMarkdown, inlineStylesForClipboard, printHtml, renderDocumentHtml, safeFileName } from "@/lib/markdown/export";
import { hasRichFormatting, htmlToMarkdown } from "@/lib/markdown/html-to-markdown";
import { computeStats, formatCount, formatReadingTime } from "@/lib/markdown/stats";
import { buildToc, findToc } from "@/lib/markdown/toc";
import { settingsStore, type Settings, type ViewMode } from "@/lib/settings";
import { getDocStore } from "@/lib/storage/doc-store";
import { MAX_IMAGE_BYTES } from "@/lib/storage/images";
import { cn } from "@/lib/utils";
import { AppBar, type ExportKind } from "./app-bar";
import { FindBar, type FindState } from "./find-bar";
import { useDebounced, useScrollSync } from "./hooks";
import { PreviewPane } from "./preview-pane";
import { Sidebar } from "./sidebar";
import { SourceEditor, type SourceEditorHandle } from "./source-editor";
import { Toolbar, type ToolbarAction } from "./toolbar";

const TEXT_FILE = /\.(?:md|markdown|mdown|mkd|mdx|txt|text)$/i;
const MAX_TEXT_BYTES = 5 * 1024 * 1024;
const EXPORT_ERRORS = [
  "The print preview did not load", "The print preview is not available", "Printing failed",
  "The browser blocked access to the clipboard", "Could not read the image", "Database request failed",
];

const NO_MATCHES: FindResult = { matches: [], error: null, truncated: false };

type Cursor = { line: number; column: number; selected: number; selectedWords: number };

/** The smallest single replacement that turns `before` into `after`. */
function diffEdit(before: string, after: string): Edit {
  let prefix = 0;
  const max = Math.min(before.length, after.length);
  while (prefix < max && before.charCodeAt(prefix) === after.charCodeAt(prefix)) prefix++;
  let suffix = 0;
  while (suffix < max - prefix && before.charCodeAt(before.length - 1 - suffix) === after.charCodeAt(after.length - 1 - suffix)) suffix++;
  const insert = after.slice(prefix, after.length - suffix);
  return { from: prefix, to: before.length - suffix, insert, selStart: prefix + insert.length, selEnd: prefix + insert.length };
}

function isTextFile(file: File): boolean {
  return TEXT_FILE.test(file.name) || file.type === "text/plain" || file.type === "text/markdown" || file.type === "text/x-markdown";
}

export function EditorApp() {
  const lang = useLocale();
  const store = getDocStore();
  const { ready, persistent, docs, activeId } = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const settings = useSyncExternalStore(settingsStore.subscribe, settingsStore.getSnapshot, settingsStore.getServerSnapshot);
  const router = useRouter();
  const params = useSearchParams();

  const editorRef = useRef<SourceEditorHandle>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const splitRef = useRef<HTMLDivElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const filePickerRef = useRef<HTMLInputElement>(null);
  const lastModeRef = useRef<ViewMode>("split");
  const sampleHandledRef = useRef(false);

  const [find, setFind] = useState<FindState>({
    open: false,
    showReplace: false,
    query: "",
    replacement: "",
    options: { caseSensitive: false, wholeWord: false, regex: false },
    active: 0,
    revealToken: 0,
  });
  const [cursor, setCursor] = useState<Cursor>({ line: 1, column: 1, selected: 0, selectedWords: 0 });
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const [highlighterRevision, setHighlighterRevision] = useState(0);

  const doc = docs.find((d) => d.id === activeId);
  const docId = doc?.id ?? "";
  const content = doc?.content ?? "";
  const mode = settings.viewMode;
  const focusMode = mode === "focus";
  const showEditor = mode !== "preview";
  const showPreview = mode === "split" || mode === "preview";

  useEffect(() => {
    void store.init();
  }, [store]);

  useEffect(() => {
    if (ready) void store.refreshLanguage().catch(() => toast.error("The image could not be stored in this browser"));
  }, [ready, store, lang]);

  // /editor/?sample=1 opens the sample document.
  useEffect(() => {
    if (!ready || sampleHandledRef.current || params.get("sample") !== "1") return;
    sampleHandledRef.current = true;
    void store.openSample().then(() => {
      const next = new URLSearchParams(window.location.search);
      next.delete("sample");
      router.replace(next.size ? `/editor/?${next}` : "/editor/");
    });
  }, [ready, params, store, router]);

  // --- Rendering -----------------------------------------------------------------------------

  const delayed = useDebounced(content, content.length > 60_000 ? 320 : 110, `${docId}:${lang}`);
  const rendered = useMemo(
    () => renderMarkdown(delayed, { math: settings.math, mermaid: settings.mermaid, revision: highlighterRevision }),
    [delayed, settings.math, settings.mermaid, highlighterRevision],
  );
  const stats = useMemo(() => computeStats(delayed, lang), [delayed, lang]);

  useEffect(() => {
    if (!rendered.needsHighlighter) return;
    let current = true;
    void loadHighlighter().then(
      () => current && setHighlighterRevision((n) => n + 1),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [rendered.needsHighlighter]);

  const sync = useScrollSync(settings.syncScroll && mode === "split", editorRef, previewRef);

  // --- Editing -------------------------------------------------------------------------------

  const handleChange = useCallback((value: string) => store.setContent(docId, value), [store, docId]);

  const handleCursor = useCallback((start: number, end: number) => {
    const value = editorRef.current?.element()?.value ?? "";
    let line = 1;
    let lineStart = 0;
    for (let i = value.indexOf("\n"); i !== -1 && i < start; i = value.indexOf("\n", i + 1)) {
      line++;
      lineStart = i + 1;
    }
    const selected = end - start;
    const selectedWords = selected > 0 && selected < 100_000 ? computeStats(value.slice(start, end)).words : 0;
    setCursor((previous) =>
      previous.line === line && previous.column === start - lineStart + 1 && previous.selected === selected && previous.selectedWords === selectedWords
        ? previous
        : { line, column: start - lineStart + 1, selected, selectedWords },
    );
  }, []);

  const run = (command: (state: EditorState) => Edit | null) => {
    const editor = editorRef.current;
    if (!editor) return;
    const edit = command(editor.getState());
    if (edit) editor.apply(edit);
  };

  const insertToc = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const state = editor.getState();
    const toc = buildToc(renderMarkdown(state.value, { math: settings.math, mermaid: settings.mermaid }).headings);
    const existing = findToc(state.value);
    if (existing) {
      editor.apply({ from: existing.from, to: existing.to, insert: toc, selStart: existing.from, selEnd: existing.from });
      toast.success("Table of contents updated");
    } else {
      editor.apply(insertBlock(state, toc));
    }
  };

  const handleAction = (action: ToolbarAction) => {
    switch (action) {
      case "bold":
        return run((s) => toggleWrap(s, "**"));
      case "italic":
        return run((s) => toggleWrap(s, "*"));
      case "strike":
        return run((s) => toggleWrap(s, "~~"));
      case "code":
        return run((s) => toggleWrap(s, "`"));
      case "link":
        return run(insertLink);
      case "bullet":
      case "ordered":
      case "task":
        return run((s) => toggleList(s, action));
      case "quote":
        return run(toggleQuote);
      case "codeblock":
        return run(insertCodeBlock);
      case "table":
        return run((s) => insertTable(s));
      case "rule":
        return run((s) => insertBlock(s, "---"));
      case "toc":
        return insertToc();
      case "find":
        return openFind(false);
      default:
        return run((s) => setHeading(s, Number(action.slice(1))));
    }
  };

  const handleEditorKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    sync.setActive("editor");
    if (!(event.ctrlKey || event.metaKey) || event.getModifierState("AltGraph")) return;
    const key = event.key.toLowerCase();
    let action: ToolbarAction | null = null;
    if (!event.altKey && !event.shiftKey) {
      if (key === "b") action = "bold";
      else if (key === "i") action = "italic";
      else if (key === "k") action = "link";
      else if (key === "e") action = "code";
    } else if (event.shiftKey && !event.altKey) {
      if (key === "x") action = "strike";
      else if (event.code === "Digit7") action = "ordered";
      else if (event.code === "Digit8") action = "bullet";
      else if (event.code === "Digit9") action = "task";
      else if (event.code === "Period") action = "quote";
    } else if (event.altKey && !event.shiftKey) {
      const digit = /^Digit([1-6])$/.exec(event.code);
      if (digit) action = `h${digit[1]}` as ToolbarAction;
    }
    if (action) {
      event.preventDefault();
      handleAction(action);
    }
  };

  // --- Find and replace ----------------------------------------------------------------------

  const result = useMemo(() => (find.open ? findMatches(content, find.query, find.options) : NO_MATCHES), [find.open, find.query, find.options, content]);
  const activeMatch = result.matches.length > 0 ? Math.min(find.active, result.matches.length - 1) : -1;

  function openFind(showReplace: boolean) {
    const editor = editorRef.current;
    if (!editor) return;
    if (mode === "preview") setViewMode("split");
    const state = editor.getState();
    const selection = state.value.slice(state.start, state.end);
    const seed = selection && selection.length <= 200 && !selection.includes("\n") ? selection : null;
    // Rendered at once, so the search box exists and can take focus before the next key press.
    flushSync(() => {
      setFind((previous) => {
        const query = seed ?? previous.query;
        const matches = findMatches(state.value, query, previous.options).matches;
        const nearest = matches.findIndex((m) => m.to > state.start);
        return {
          ...previous,
          open: true,
          showReplace: showReplace || previous.showReplace,
          query,
          active: nearest === -1 ? 0 : nearest,
          revealToken: previous.revealToken + 1,
        };
      });
    });
    findInputRef.current?.focus();
    findInputRef.current?.select();
  }

  const closeFind = () => {
    const match = activeMatch >= 0 ? result.matches[activeMatch] : null;
    setFind((previous) => ({ ...previous, open: false }));
    if (match) editorRef.current?.select(match.from, match.to);
    else editorRef.current?.focus();
  };

  const stepFind = (direction: 1 | -1) => {
    const count = result.matches.length;
    if (count === 0) return;
    setFind((previous) => ({ ...previous, active: (Math.min(previous.active, count - 1) + direction + count) % count, revealToken: previous.revealToken + 1 }));
  };

  const replaceOne = () => {
    const editor = editorRef.current;
    const match = activeMatch >= 0 ? result.matches[activeMatch] : null;
    if (!editor || !match) return;
    const text = replacementFor(content, match, find.query, find.replacement, find.options);
    editor.apply({ from: match.from, to: match.to, insert: text, selStart: match.from + text.length, selEnd: match.from + text.length }, { keepFocus: true });
    // Go on to the first match after the new text. Staying on the same index replaced the replacement
    // again whenever it contained the search text (cat -> cats -> catss).
    const after = match.from + text.length;
    const updated = content.slice(0, match.from) + text + content.slice(match.to);
    const next = findMatches(updated, find.query, find.options).matches.findIndex((m) => m.from >= after);
    setFind((previous) => ({ ...previous, active: next === -1 ? 0 : next, revealToken: previous.revealToken + 1 }));
  };

  const replaceEverything = () => {
    const editor = editorRef.current;
    const count = result.matches.length;
    if (!editor || count === 0) return;
    const value = editor.getState().value;
    const next = replaceAll(value, find.query, find.replacement, find.options);
    if (next === value) return;
    editor.apply(diffEdit(value, next), { keepFocus: true });
    toast.success(<Notice message={() => formatCount(count, "Replaced {count}{more} match", "Replaced {count}{more} matches", { more: result.truncated ? "+" : "" })} />);
  };

  // --- View ----------------------------------------------------------------------------------

  function setViewMode(next: ViewMode) {
    if (next === "focus" && mode === "focus") next = lastModeRef.current;
    else if (next === "focus") lastModeRef.current = mode;
    settingsStore.update({ viewMode: next });
    if (next !== "preview") requestAnimationFrame(() => editorRef.current?.focus());
  }

  const onWindowKey = useEffectEvent((event: KeyboardEvent) => {
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (mod && !event.shiftKey && key === "f" && showEditor) {
      event.preventDefault();
      openFind(event.altKey);
    } else if (mod && !event.shiftKey && !event.altKey && key === "h" && showEditor) {
      event.preventDefault();
      openFind(true);
    } else if (mod && !event.shiftKey && !event.altKey && key === "s") {
      event.preventDefault();
      void store.flush();
      toast.success("Saved in this browser", { description: "Changes are saved automatically. Use Export to download a file.", id: "saved" });
    } else if (event.altKey && !mod && !event.shiftKey && /^Digit[1-4]$/.test(event.code) && !/Mac|iPhone|iPad/.test(navigator.platform)) {
      // Not on a Mac: there Option+digit types a character (# on a UK keyboard, | @ # on a Spanish one).
      event.preventDefault();
      setViewMode((["editor", "split", "preview", "focus"] as const)[Number(event.code.slice(5)) - 1]);
    } else if (event.key === "Escape" && focusMode && !find.open && !event.defaultPrevented) {
      setViewMode(lastModeRef.current);
    }
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onWindowKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const jumpToHeading = (heading: Heading) => {
    setMobileSidebar(false);
    if (showEditor) {
      sync.setActive("editor");
      editorRef.current?.scrollToLine(heading.line);
      editorRef.current?.focus();
    }
    if (showPreview && (!showEditor || !settings.syncScroll)) {
      previewRef.current?.querySelector(`[id="${CSS.escape(heading.slug)}"]`)?.scrollIntoView({ block: "start" });
    }
  };

  const jumpToLine = (line: number) => {
    if (!showEditor) return;
    editorRef.current?.scrollToLine(line);
    editorRef.current?.focus();
  };

  const toggleTask = (line: number) => {
    const editor = editorRef.current;
    const area = editor?.element();
    if (!editor || !area) return;
    const state = editor.getState();
    const edit = toggleTaskAtLine(state.value, line);
    if (!edit) return;
    const scrollTop = area.scrollTop;
    // The edit replaces one character, so the caret can go back exactly where it was.
    editor.apply({ ...edit, selStart: state.start, selEnd: state.end }, { keepFocus: true });
    area.scrollTop = scrollTop;
  };

  // --- Files, images and paste ---------------------------------------------------------------

  const embedImages = async (files: File[]) => {
    const editor = editorRef.current;
    if (!editor) return;
    const parts: string[] = [];
    for (const file of files) {
      if (file.size > MAX_IMAGE_BYTES) {
        toast.error(<Notice message={() => t("{name} is larger than 20 MB", { name: file.name || t("Image") })} />);
        continue;
      }
      try {
        const id = await store.images.add(file, file.name || "image");
        const alt = (file.name || t("image")).replace(/\.[a-z0-9]+$/i, "").replace(/[[\]]/g, "");
        parts.push(`![${alt}](attachment:${id})`);
      } catch {
        toast.error("The image could not be stored in this browser");
      }
    }
    if (parts.length === 0) return;
    const state = editor.getState();
    const text = parts.join("\n\n");
    editor.apply({ from: state.start, to: state.end, insert: text, selStart: state.start + text.length, selEnd: state.start + text.length });
    toast.success(parts.length === 1 ? "Image embedded" : <Notice message={() => formatCount(parts.length, "{count} image embedded", "{count} images embedded")} />, { description: "Stored in this browser and included when you export." });
  };

  const openTextFiles = async (files: File[]) => {
    let opened = 0;
    for (const file of files) {
      if (file.size > MAX_TEXT_BYTES) {
        toast.error(<Notice message={() => t("{name} is larger than 5 MB", { name: file.name })} />);
        continue;
      }
      try {
        const raw = (await file.text()).replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "");
        const text = await importMarkdown(raw, store.images);
        store.create({ title: file.name.replace(TEXT_FILE, "") || t("Untitled"), content: text });
        opened++;
      } catch {
        toast.error(<Notice message={() => t("{name} could not be read", { name: file.name })} />);
      }
    }
    if (opened > 0) toast.success(opened === 1 ? "File opened" : <Notice message={() => formatCount(opened, "{count} file opened", "{count} files opened")} />);
  };

  const handleFiles = (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    const texts = files.filter((f) => !f.type.startsWith("image/") && isTextFile(f));
    if (texts.length > 0) void openTextFiles(texts);
    if (images.length > 0) void embedImages(images);
    if (texts.length + images.length < files.length) toast.error("Only Markdown, text and image files can be opened");
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const data = event.clipboardData;
    const text = data.getData("text/plain");
    const images = [...data.files].filter((f) => f.type.startsWith("image/"));
    if (images.length > 0 && !text.trim()) {
      event.preventDefault();
      void embedImages(images);
      return;
    }
    const html = data.getData("text/html");
    if (!settings.convertPaste || !html || data.types.includes("vscode-editor-data") || !hasRichFormatting(html)) return;
    event.preventDefault();
    const insert = (value: string) => {
      const editor = editorRef.current;
      if (!editor) return;
      const state = editor.getState();
      editor.apply({ from: state.start, to: state.end, insert: value, selStart: state.start + value.length, selEnd: state.start + value.length });
    };
    void htmlToMarkdown(html).then(
      (markdown) => insert(markdown || text),
      () => insert(text),
    );
  };

  const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

  // --- Export --------------------------------------------------------------------------------

  const handleExport = async (kind: ExportKind, target = doc) => {
    if (!target) return;
    await store.flush();
    const source = target.id === docId ? (editorRef.current?.getState().value ?? target.content) : target.content;
    const name = safeFileName(target.title);
    const options = { math: settings.math, mermaid: settings.mermaid };
    try {
      if (kind === "markdown") {
        downloadText(`${name}.md`, await exportMarkdown(source, store.images), "text/markdown");
        toast.success(<Notice message={() => t("Downloaded {name}", { name: `${name}.md` })} />);
      } else if (kind === "copy-markdown") {
        await copyText(source);
        toast.success("Markdown copied");
      } else {
        const body = await renderDocumentHtml(source, options, store.images);
        if (kind === "html") {
          downloadText(`${name}.html`, buildStandaloneHtml(target.title, body, settings.previewTheme), "text/html");
          toast.success(<Notice message={() => t("Downloaded {name}", { name: `${name}.html` })} />);
        } else if (kind === "pdf") {
          await printHtml(buildStandaloneHtml(target.title, body, settings.previewTheme), name);
          toast.message("Choose “Save as PDF” as the printer", { description: "The document is laid out for paper, without the editor around it.", id: "print" });
        } else if (kind === "copy-html") {
          await copyText(clipboardHtml(body));
          toast.success("HTML copied");
        } else {
          const rich = inlineStylesForClipboard(body);
          await copyRich(rich.html, rich.text);
          toast.success("Copied as rich text", { description: "Paste it into an email or a document." });
        }
      }
    } catch (error) {
      const key = EXPORT_ERRORS.find((message) => error instanceof Error && error.message === message);
      const fallback = kind === "pdf" ? "Printing failed" : kind.startsWith("copy-") ? "The browser blocked access to the clipboard" : undefined;
      const detail = key ?? fallback;
      toast.error("That did not work", { description: detail ? <Notice message={() => t(detail)} /> : undefined });
    }
  };

  const deleteDoc = (id: string) => {
    const removed = store.remove(id);
    if (!removed) return;
    toast(<Notice message={() => t("Deleted “{title}”", { title: removed.title })} />, { action: { label: "Undo", onClick: () => store.restore(removed) }, duration: 8000 });
  };

  // --- Layout --------------------------------------------------------------------------------

  const ratio = dragRatio ?? settings.splitRatio;
  const ratioFromPointer = (clientX: number): number => {
    const rect = splitRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return ratio;
    const offset = rtl() ? rect.right - clientX : clientX - rect.left;
    return Math.min(0.8, Math.max(0.2, offset / rect.width));
  };

  const sidebar = (
    <Sidebar
      docs={docs}
      activeId={activeId}
      headings={rendered.headings}
      tab={settings.sidebarTab}
      persistent={persistent}
      onTab={(tab) => settingsStore.update({ sidebarTab: tab })}
      onSelect={(id) => {
        store.setActive(id);
        setMobileSidebar(false);
      }}
      onSelectResult={(id, query) => {
        store.setActive(id);
        setMobileSidebar(false);
        if (mode === "preview") settingsStore.update({ viewMode: "split" });
        setFind((previous) => ({ ...previous, open: true, query, active: 0, options: { caseSensitive: false, wholeWord: false, regex: false }, revealToken: previous.revealToken + 1 }));
      }}
      onNew={() => {
        store.create();
        setMobileSidebar(false);
      }}
      onOpenFiles={() => filePickerRef.current?.click()}
      onSample={() => {
        void store.openSample();
        setMobileSidebar(false);
      }}
      onRename={(id, title) => store.rename(id, title)}
      onDuplicate={(id) => store.duplicate(id)}
      onDownload={(id) => void handleExport("markdown", store.get(id))}
      onDelete={deleteDoc}
      onHeading={jumpToHeading}
    />
  );

  if (!ready || !doc) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background text-sm text-muted-foreground" role="status">
        Opening your documents…
      </div>
    );
  }

  return (
    <div
      className="relative flex h-dvh flex-col overflow-hidden bg-background"
      onDragEnter={(event) => {
        if (hasFiles(event)) setDragging(true);
      }}
      onDragOver={(event) => {
        if (hasFiles(event)) event.preventDefault();
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setDragging(false);
        handleFiles([...event.dataTransfer.files]);
      }}
    >
      {!focusMode && (
        <AppBar
          title={doc.title}
          settings={settings}
          sidebarOpen={settings.sidebarOpen}
          onToggleSidebar={() => settingsStore.update({ sidebarOpen: !settings.sidebarOpen })}
          onOpenMobileSidebar={() => setMobileSidebar(true)}
          onRename={(title) => store.rename(doc.id, title)}
          onViewMode={setViewMode}
          onSettings={(patch: Partial<Settings>) => settingsStore.update(patch)}
          onExport={(kind) => void handleExport(kind)}
        />
      )}

      <div className="flex min-h-0 flex-1">
        {!focusMode && settings.sidebarOpen && <aside className="hidden w-64 shrink-0 border-e md:block lg:w-72">{sidebar}</aside>}

        <div className="flex min-w-0 flex-1 flex-col">
          {!focusMode && showEditor && <Toolbar onAction={handleAction} onImages={(files) => void embedImages(files)} />}

          <div ref={splitRef} className="flex min-h-0 flex-1 flex-col md:flex-row" style={{ "--split": `${ratio * 100}%` } as React.CSSProperties}>
            <section
              aria-label="Editor"
              className={cn(
                "flex min-h-0 min-w-0 flex-col",
                focusMode ? "bg-paper" : "bg-background",
                !showEditor && "hidden",
                mode === "split" ? "flex-1 md:flex-none md:basis-[var(--split)]" : "flex-1",
              )}
              onPointerEnter={() => sync.setActive("editor")}
              onPointerDown={() => sync.setActive("editor")}
              onTouchStart={() => sync.setActive("editor")}
              onWheel={() => sync.setActive("editor")}
            >
              {find.open && (
                <FindBar
                  state={{ ...find, active: Math.max(0, activeMatch) }}
                  result={result}
                  queryRef={findInputRef}
                  onChange={(patch) => setFind((previous) => ({ ...previous, ...patch }))}
                  onStep={stepFind}
                  onReplace={replaceOne}
                  onReplaceAll={replaceEverything}
                  onClose={closeFind}
                />
              )}
              <SourceEditor
                key={doc.id}
                ref={editorRef}
                docId={doc.id}
                sample={doc.sample}
                initialValue={doc.content}
                fontSize={focusMode ? Math.max(16, settings.editorFontSize + 1) : settings.editorFontSize}
                spellcheck={settings.spellcheck}
                measure={focusMode ? 760 : undefined}
                matches={result.matches}
                activeMatch={activeMatch}
                revealToken={find.revealToken}
                onChange={handleChange}
                onCursor={handleCursor}
                onScroll={sync.onEditorScroll}
                onKeyDown={handleEditorKeyDown}
                onPaste={handlePaste}
              />
            </section>

            {mode === "split" && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize editor and preview"
                aria-valuemin={20}
                aria-valuemax={80}
                aria-valuenow={Math.round(ratio * 100)}
                tabIndex={0}
                className="group relative hidden w-px shrink-0 cursor-col-resize touch-none bg-border outline-none md:block"
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setDragRatio(ratioFromPointer(event.clientX));
                }}
                onPointerMove={(event) => {
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) setDragRatio(ratioFromPointer(event.clientX));
                }}
                onPointerUp={(event) => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                  event.currentTarget.releasePointerCapture(event.pointerId);
                  settingsStore.update({ splitRatio: ratioFromPointer(event.clientX) });
                  setDragRatio(null);
                }}
                onPointerCancel={() => setDragRatio(null)}
                onDoubleClick={() => settingsStore.update({ splitRatio: 0.5 })}
                onKeyDown={(event) => {
                  const step = rtl() ? -0.02 : 0.02;
                  if (event.key === "ArrowLeft") settingsStore.update({ splitRatio: settings.splitRatio - step });
                  else if (event.key === "ArrowRight") settingsStore.update({ splitRatio: settings.splitRatio + step });
                  else if (event.key === "Home") settingsStore.update({ splitRatio: 0.5 });
                }}
              >
                <span className="absolute inset-y-0 -left-1 z-10 w-[9px] transition-colors group-hover:bg-brand/50 group-focus-visible:bg-brand/70 group-active:bg-brand/70" />
              </div>
            )}

            {showPreview && (
              <section
                aria-label="Preview"
                className="min-h-0 min-w-0 flex-1 max-md:border-t"
                onPointerEnter={() => sync.setActive("preview")}
                onPointerDown={() => sync.setActive("preview")}
                onTouchStart={() => sync.setActive("preview")}
                onWheel={() => sync.setActive("preview")}
                onKeyDown={() => sync.setActive("preview")}
              >
                <PreviewPane
                  html={rendered.html}
                  theme={settings.previewTheme}
                  images={store.images}
                  scrollRef={previewRef}
                  onLayout={sync.invalidate}
                  onScroll={sync.onPreviewScroll}
                  onToggleTask={toggleTask}
                  onJumpToLine={jumpToLine}
                />
              </section>
            )}
          </div>

          <footer className={cn("flex min-h-7 flex-wrap shrink-0 items-center gap-x-3 gap-y-1 border-t px-3 py-1 text-[11px] text-muted-foreground tabular", focusMode ? "border-transparent bg-paper" : "bg-background")}>
            {!focusMode && (
              <span className={cn("flex items-center gap-1", !persistent && "text-destructive")}>
                {persistent ? <CheckCircle2 className="size-3" /> : <TriangleAlert className="size-3" />}
                <span className="max-sm:hidden">{persistent ? "Saved in this browser" : "Not saved: storage is blocked"}</span>
              </span>
            )}
            {showEditor && (
              <span className="max-sm:hidden" translate="no">
                {t("Ln {line}, Col {column}", { line: cursor.line.toLocaleString(lang), column: cursor.column.toLocaleString(lang) })}
                {cursor.selected > 0 && ` · ${formatCount(cursor.selectedWords, "{count} word", "{count} words")}, ${formatCount(cursor.selected, "{count} char selected", "{count} chars selected")}`}
              </span>
            )}
            <span id="editor-keyboard-hint" className="sr-only">
              Tab indents. Press Escape, then Tab, to move focus out of the editor.
            </span>
            <span className="ms-auto flex flex-wrap items-center gap-x-3" aria-live="off" translate="no">
              <span>{formatCount(stats.words, "{count} word", "{count} words")}</span>
              <span>
                <span className="max-sm:hidden">{formatCount(stats.characters, "{count} character", "{count} characters")}</span>
                <span className="sm:hidden">{formatCount(stats.characters, "{count} char", "{count} chars")}</span>
              </span>
              <span className="max-sm:hidden">{formatCount(stats.lines, "{count} line", "{count} lines")}</span>
              <span>{formatReadingTime(stats.readingMinutes)}</span>
            </span>
          </footer>
        </div>
      </div>

      {focusMode && (
        <button
          type="button"
          onClick={() => setViewMode(lastModeRef.current)}
          className="absolute top-3 right-4 flex items-center gap-1.5 rounded-full border bg-background/90 px-3 py-1.5 text-xs text-muted-foreground opacity-50 shadow-sm outline-none backdrop-blur transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <Minimize2 className="size-3.5" /> Exit focus mode <kbd className="font-mono opacity-70">Esc</kbd>
        </button>
      )}

      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-brand bg-brand-soft px-10 py-8 text-center">
            <FileUp className="size-8 text-brand-ink" />
            <p className="text-base font-medium">Drop to open</p>
            <p className="max-w-xs text-sm text-muted-foreground">Markdown and text files open as new documents. Images are embedded where the cursor is.</p>
          </div>
        </div>
      )}

      <Sheet open={mobileSidebar} onOpenChange={setMobileSidebar}>
        <SheetContent side={rtl() ? "right" : "left"} className="w-[19rem] gap-0 p-0 md:hidden" aria-describedby={undefined}>
          <SheetHeader className="sr-only">
            <SheetTitle>Documents and outline</SheetTitle>
            <SheetDescription>Switch documents or jump to a heading.</SheetDescription>
          </SheetHeader>
          {mobileSidebar && sidebar}
        </SheetContent>
      </Sheet>

      <input
        ref={filePickerRef}
        type="file"
        accept=".md,.markdown,.mdown,.mkd,.mdx,.txt,.text,text/markdown,text/plain"
        multiple
        hidden
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length > 0) handleFiles(files);
        }}
      />
    </div>
  );
}

/** Toast bodies live in a separate React tree and can outlive a locale switch. */
function Notice({ message }: { message: () => string }) {
  useLocale();
  return <span translate="no">{message()}</span>;
}
