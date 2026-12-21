"use client";

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, type ClipboardEvent, type KeyboardEvent, type Ref } from "react";
import { useLocale } from "@/use-locale";
import { applyEdit, continueOnEnter, indentOnTab, offsetOfLine, type Edit, type EditorState } from "@/lib/editor/commands";
import type { Match } from "@/lib/editor/find";
import { cn } from "@/lib/utils";

/** Where each source line sits inside the scrollable editor, in pixels. */
export type LineMetrics = { tops: number[]; height: number; lineHeight: number };

export type SourceEditorHandle = {
  element(): HTMLTextAreaElement | null;
  getState(): EditorState;
  /** Applies an edit through the browser's undo history. */
  apply(edit: Edit, options?: { keepFocus?: boolean }): void;
  focus(): void;
  select(from: number, to: number): void;
  scrollToLine(line: number): void;
  metrics(): LineMetrics;
};

type Props = {
  ref: Ref<SourceEditorHandle>;
  docId: string;
  sample?: boolean;
  initialValue: string;
  fontSize: number;
  spellcheck: boolean;
  /** Maximum width of the text column in pixels; used by focus mode. */
  measure?: number;
  matches: Match[];
  activeMatch: number;
  /** Changes whenever the active match should be scrolled into view. */
  revealToken: number;
  className?: string;
  onChange(value: string): void;
  onCursor(start: number, end: number): void;
  onScroll(): void;
  onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void;
  onPaste(event: ClipboardEvent<HTMLTextAreaElement>): void;
};

/** Caret and scroll position of each document, restored when it is opened again. */
const positions = new Map<string, { start: number; end: number; scrollTop: number }>();

export function SourceEditor({ ref, docId, sample, initialValue, fontSize, spellcheck, measure, matches, activeMatch, revealToken, className, onChange, onCursor, onScroll, onKeyDown, onPaste }: Props) {
  const lang = useLocale();
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const metricsRef = useRef<LineMetrics>({ tops: [0], height: 0, lineHeight: 24 });
  const matchesRef = useRef<{ matches: Match[]; active: number }>({ matches: [], active: -1 });
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabReleasedRef = useRef(false);

  /** Rebuilds the mirror: one block per source line, with search matches marked. */
  const rebuild = useCallback(() => {
    const area = areaRef.current;
    const mirror = mirrorRef.current;
    if (!area || !mirror || area.clientWidth === 0) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    mirror.style.width = `${area.clientWidth}px`;
    const text = area.value;
    const { matches: found, active } = matchesRef.current;
    const fragment = document.createDocumentFragment();
    let offset = 0;
    let m = 0;
    for (const line of text.split("\n")) {
      const block = document.createElement("div");
      const end = offset + line.length;
      while (m < found.length && found[m].to <= offset) m++;
      if (line.length > 0 && m < found.length && found[m].from < end) {
        let pos = offset;
        let k = m;
        while (k < found.length && found[k].from < end) {
          const from = Math.max(found[k].from, offset);
          const to = Math.min(found[k].to, end);
          if (to > from) {
            if (from > pos) block.append(text.slice(pos, from));
            const mark = document.createElement("mark");
            if (k === active) mark.className = "active";
            mark.textContent = text.slice(from, to);
            block.append(mark);
            pos = to;
          }
          if (found[k].to > end) break;
          k++;
        }
        if (pos < end) block.append(text.slice(pos, end));
        m = k;
      } else {
        block.textContent = line || "\u200b";
      }
      fragment.append(block);
      offset = end + 1;
    }
    mirror.replaceChildren(fragment);
    const blocks = mirror.children;
    const tops = new Array<number>(blocks.length);
    for (let i = 0; i < blocks.length; i++) tops[i] = (blocks[i] as HTMLElement).offsetTop;
    metricsRef.current = { tops, height: mirror.offsetHeight, lineHeight: parseFloat(getComputedStyle(area).lineHeight) || 24 };
    mirror.style.transform = `translateY(${-area.scrollTop}px)`;
  }, []);

  const schedule = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const length = areaRef.current?.value.length ?? 0;
    timerRef.current = setTimeout(rebuild, length > 150_000 ? 450 : 120);
  }, [rebuild]);

  const getState = useCallback((): EditorState => {
    const area = areaRef.current;
    return area ? { value: area.value, start: area.selectionStart, end: area.selectionEnd } : { value: "", start: 0, end: 0 };
  }, []);

  const apply = useCallback(
    (edit: Edit, options?: { keepFocus?: boolean }) => {
      const area = areaRef.current;
      if (!area) return;
      const previous = document.activeElement;
      applyEdit(area, edit);
      if (options?.keepFocus && previous instanceof HTMLElement && previous !== area) previous.focus({ preventScroll: true });
      const state = getState();
      onCursor(state.start, state.end);
    },
    [getState, onCursor],
  );

  useImperativeHandle(
    ref,
    () => ({
      element: () => areaRef.current,
      getState,
      apply,
      focus: () => areaRef.current?.focus({ preventScroll: true }),
      select: (from, to) => {
        const area = areaRef.current;
        if (!area) return;
        area.focus({ preventScroll: true });
        area.setSelectionRange(from, to);
        onCursor(from, to);
      },
      scrollToLine: (line) => {
        const area = areaRef.current;
        if (!area) return;
        if (timerRef.current) rebuild();
        const { tops } = metricsRef.current;
        const top = tops[Math.max(0, Math.min(tops.length - 1, line))] ?? 0;
        area.scrollTop = Math.max(0, top - 20);
        const offset = offsetOfLine(area.value, line);
        area.setSelectionRange(offset, offset);
        onCursor(offset, offset);
      },
      metrics: () => {
        if (timerRef.current) rebuild();
        return metricsRef.current;
      },
    }),
    [getState, apply, rebuild, onCursor],
  );

  // Keep the native undo stack intact. Only untouched samples follow the UI language.
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!sample || !area || area.value === initialValue) return;
    const { selectionStart, selectionEnd, scrollTop } = area;
    area.value = initialValue;
    area.setSelectionRange(selectionStart, selectionEnd);
    area.scrollTop = scrollTop;
    rebuild();
    onCursor(area.selectionStart, area.selectionEnd);
  }, [sample, initialValue, onCursor, rebuild]);

  // Restore the caret and scroll position of this document, and remember them on the way out.
  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const saved = positions.get(docId);
    if (saved) {
      area.setSelectionRange(saved.start, saved.end);
      area.scrollTop = saved.scrollTop;
    }
    if (window.matchMedia("(pointer: fine)").matches) area.focus({ preventScroll: true });
    onCursor(area.selectionStart, area.selectionEnd);
    return () => {
      positions.set(docId, { start: area.selectionStart, end: area.selectionEnd, scrollTop: area.scrollTop });
    };
  }, [docId, onCursor]);

  // Keep the mirror in step with the text box: its size, its font and the web fonts loading.
  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    rebuild();
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(rebuild);
    });
    observer.observe(area);
    let alive = true;
    void document.fonts?.ready.then(() => {
      if (alive) rebuild();
    });
    return () => {
      alive = false;
      observer.disconnect();
      cancelAnimationFrame(frame);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [rebuild, fontSize, measure, lang]);

  useEffect(() => {
    matchesRef.current = { matches, active: activeMatch };
    rebuild();
  }, [matches, activeMatch, rebuild]);

  useEffect(() => {
    const area = areaRef.current;
    const mark = mirrorRef.current?.querySelector<HTMLElement>("mark.active");
    if (!area || !mark) return;
    const top = mark.offsetTop + (mark.offsetParent === mirrorRef.current ? 0 : ((mark.parentElement as HTMLElement | null)?.offsetTop ?? 0));
    if (top < area.scrollTop + 40 || top > area.scrollTop + area.clientHeight - 80) {
      area.scrollTop = Math.max(0, top - area.clientHeight / 3);
    }
  }, [revealToken]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown(event);
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
    if (event.key === "Escape") {
      // Tab normally indents. Escape hands Tab back to the browser so that keyboard users can
      // move on to the next control.
      tabReleasedRef.current = true;
      return;
    }
    if (event.key === "Tab" && plain) {
      if (tabReleasedRef.current) return;
      event.preventDefault();
      apply(indentOnTab(getState(), event.shiftKey));
      return;
    }
    if (event.key === "Enter" && plain && !event.shiftKey) {
      const edit = continueOnEnter(getState());
      if (edit) {
        event.preventDefault();
        apply(edit);
      }
    }
    if (!["Shift", "Control", "Alt", "Meta"].includes(event.key)) tabReleasedRef.current = false;
  };

  return (
    <div
      className={cn("relative min-h-0 flex-1", className)}
      style={{ "--editor-font-size": `${fontSize}px`, "--editor-measure": measure ? `${measure}px` : "100%" } as React.CSSProperties}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div translate="no" ref={mirrorRef} className="editor-text editor-mirror" />
      </div>
      <textarea
        ref={areaRef}
        className="editor-text absolute inset-0"
        defaultValue={initialValue}
        aria-label="Markdown source"
        aria-describedby="editor-keyboard-hint"
        placeholder="Start writing Markdown…"
        spellCheck={spellcheck}
        autoCapitalize="sentences"
        autoComplete="off"
        autoCorrect="off"
        onInput={(event) => {
          onChange(event.currentTarget.value);
          schedule();
        }}
        onSelect={(event) => onCursor(event.currentTarget.selectionStart, event.currentTarget.selectionEnd)}
        onScroll={(event) => {
          if (mirrorRef.current) mirrorRef.current.style.transform = `translateY(${-event.currentTarget.scrollTop}px)`;
          onScroll();
        }}
        onFocus={() => {
          tabReleasedRef.current = false;
        }}
        onKeyDown={handleKeyDown}
        onPaste={onPaste}
      />
    </div>
  );
}
