"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import type { SourceEditorHandle } from "./source-editor";

/** The latest `value`, delayed. A change of `key` (another document) takes effect at once. */
export function useDebounced<T>(value: T, delay: number, key: string): T {
  const [state, setState] = useState({ value, key });
  useEffect(() => {
    const timer = setTimeout(() => setState({ value, key }), delay);
    return () => clearTimeout(timer);
  }, [value, delay, key]);
  return state.key === key ? state.value : value;
}

let now = 0;
const nowListeners = new Set<() => void>();
let nowTimer: ReturnType<typeof setInterval> | null = null;

function subscribeNow(listener: () => void): () => void {
  nowListeners.add(listener);
  if (!nowTimer) {
    now = Date.now();
    nowTimer = setInterval(() => {
      now = Date.now();
      for (const l of nowListeners) l();
    }, 30_000);
  }
  return () => {
    nowListeners.delete(listener);
    if (nowListeners.size === 0 && nowTimer) {
      clearInterval(nowTimer);
      nowTimer = null;
    }
  };
}

/** The current time, refreshed twice a minute. Zero during the server render. */
export function useNow(): number {
  return useSyncExternalStore(
    subscribeNow,
    () => now || (now = Date.now()),
    () => 0,
  );
}

type Anchor = { line: number; y: number };
type Side = "editor" | "preview";

/** Vertical offset used as the reading position, so text does not sit flush against the edge. */
const MARGIN = 20;

function lineAt(tops: number[], y: number, lastHeight: number): number {
  let low = 0;
  let high = tops.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (tops[mid] <= y) low = mid;
    else high = mid - 1;
  }
  const next = low + 1 < tops.length ? tops[low + 1] : tops[low] + lastHeight;
  const span = Math.max(1, next - tops[low]);
  return low + Math.min(1, Math.max(0, (y - tops[low]) / span));
}

function yOfLine(tops: number[], line: number, lastHeight: number): number {
  const index = Math.max(0, Math.min(tops.length - 1, Math.floor(line)));
  const next = index + 1 < tops.length ? tops[index + 1] : tops[index] + lastHeight;
  return tops[index] + (line - index) * (next - tops[index]);
}

/**
 * Keeps the editor and the preview at the same place in the document. Every block in the
 * preview knows its source line, and the editor knows where each line sits, so a scroll
 * position on one side can be translated to the other. Only the pane the user is interacting
 * with drives the other one, which avoids the two chasing each other.
 */
export function useScrollSync(enabled: boolean, editorRef: RefObject<SourceEditorHandle | null>, previewRef: RefObject<HTMLDivElement | null>) {
  const active = useRef<Side>("editor");
  const anchors = useRef<Anchor[] | null>(null);
  const frame = useRef(0);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const getAnchors = useCallback((totalLines: number): Anchor[] => {
    if (anchors.current) return anchors.current;
    const pane = previewRef.current;
    const list: Anchor[] = [];
    if (pane) {
      const base = pane.getBoundingClientRect().top - pane.scrollTop;
      let lastLine = -1;
      let lastY = -1;
      for (const el of pane.querySelectorAll<HTMLElement>("[data-line]")) {
        const line = Number(el.dataset.line);
        const y = el.getBoundingClientRect().top - base;
        if (line > lastLine && y > lastY) {
          list.push({ line, y });
          lastLine = line;
          lastY = y;
        }
      }
      if (list.length === 0 || list[0].line > 0) list.unshift({ line: 0, y: 0 });
      list.push({ line: Math.max(lastLine + 1, totalLines), y: Math.max(lastY + 1, pane.scrollHeight) });
    }
    anchors.current = list;
    return list;
  }, [previewRef]);

  const fromEditor = useCallback(() => {
    const area = editorRef.current?.element();
    const pane = previewRef.current;
    if (!area || !pane || !editorRef.current) return;
    const max = area.scrollHeight - area.clientHeight;
    const paneMax = pane.scrollHeight - pane.clientHeight;
    if (max <= 0 || paneMax <= 0) return;
    if (area.scrollTop <= 1) {
      pane.scrollTop = 0;
      return;
    }
    const { tops, lineHeight } = editorRef.current.metrics();
    const line = lineAt(tops, area.scrollTop + MARGIN, lineHeight);
    const list = getAnchors(tops.length);
    let i = 0;
    while (i < list.length - 2 && list[i + 1].line <= line) i++;
    const a = list[i];
    const b = list[i + 1] ?? a;
    const ratio = b.line > a.line ? Math.min(1, Math.max(0, (line - a.line) / (b.line - a.line))) : 0;
    pane.scrollTop = Math.max(0, a.y + ratio * (b.y - a.y) - MARGIN);
  }, [editorRef, previewRef, getAnchors]);

  const fromPreview = useCallback(() => {
    const area = editorRef.current?.element();
    const pane = previewRef.current;
    if (!area || !pane || !editorRef.current) return;
    if (pane.scrollTop <= 1) {
      area.scrollTop = 0;
      return;
    }
    const { tops, lineHeight } = editorRef.current.metrics();
    const list = getAnchors(tops.length);
    const y = pane.scrollTop + MARGIN;
    let i = 0;
    while (i < list.length - 2 && list[i + 1].y <= y) i++;
    const a = list[i];
    const b = list[i + 1] ?? a;
    const ratio = b.y > a.y ? Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y))) : 0;
    const line = a.line + ratio * (b.line - a.line);
    area.scrollTop = Math.max(0, yOfLine(tops, line, lineHeight) - MARGIN);
  }, [editorRef, previewRef, getAnchors]);

  const run = useCallback((task: () => void) => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(task);
  }, []);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const setActive = useCallback((side: Side) => {
    active.current = side;
  }, []);

  const onEditorScroll = useCallback(() => {
    if (enabledRef.current && active.current === "editor") run(fromEditor);
  }, [run, fromEditor]);

  const onPreviewScroll = useCallback(() => {
    if (enabledRef.current && active.current === "preview") run(fromPreview);
  }, [run, fromPreview]);

  /** The preview changed size: forget the measured positions and line the panes up again. */
  const invalidate = useCallback(() => {
    anchors.current = null;
    if (enabledRef.current && active.current === "editor") run(fromEditor);
  }, [run, fromEditor]);

  return { setActive, onEditorScroll, onPreviewScroll, invalidate };
}
