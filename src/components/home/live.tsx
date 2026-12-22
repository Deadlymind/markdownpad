"use client";

import { type ReactNode, useEffect, useEffectEvent, useRef } from "react";
import { deriveTitle } from "@/lib/title";
import { useLocale } from "@/use-locale";
import { useLine } from "./room";
import { Typesetter } from "./typesetter";

type Props = {
  /** What the document says before anyone has touched it, in the visitor's language. */
  source: string;
  /** Its page in English, made when the site was built. */
  html: string;
  /** The name of the text box. */
  label: string;
  /** The page number, and the title that runs along the top of every page. */
  folio: number;
  running?: string;
  className?: string;
  /** The line waits for this document before it comes in. */
  leads?: boolean;
  /** Counts up when the visitor wants the first text back. */
  round?: number;
  onChange?: (source: string, page: string) => void;
  children?: ReactNode;
};

/** A document you can write in on both sides of the line. */
export function Live({ source, html, label, folio, running, className = "", leads = false, round = 0, onChange, children }: Props) {
  const line = useLine();
  const stage = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const typed = useRef<HTMLDivElement>(null);
  const marks = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const setter = useRef<Typesetter | null>(null);
  const touched = useRef(false);
  const pointer = useRef("mouse");
  const language = useLocale();

  const placed = useEffectEvent(() => {
    if (leads) line.ready();
  });
  const changed = useEffectEvent((text: string, sheet: HTMLElement) => {
    touched.current = true;
    onChange?.(text, sheet.innerHTML);
  });

  useEffect(() => {
    if (!stage.current || !page.current || !typed.current || !marks.current || !box.current) return;
    const made = new Typesetter({ stage: stage.current, page: page.current, typed: typed.current, marks: marks.current, box: box.current }, line, { placed: () => placed(), changed: (text, sheet) => changed(text, sheet) });
    setter.current = made;
    made.start();
    return () => {
      made.stop();
      setter.current = null;
    };
  }, [line]);

  // Another language, or back to the beginning.
  const last = useRef(round);
  useEffect(() => {
    if (last.current !== round) touched.current = false;
    last.current = round;
    if (!touched.current) setter.current?.replace(source);
  }, [source, round, language]);

  return (
    <div
      ref={stage}
      className={`live ${className}`}
      onPointerDown={(event) => {
        const target = event.target as Element;
        pointer.current = event.pointerType;
        if (event.pointerType !== "mouse" || event.button !== 0 || target.closest("input, .live-aside")) return;
        if ((event.ctrlKey || event.metaKey) && target.closest("a")) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        setter.current?.press(event);
      }}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" && event.buttons === 1) setter.current?.drag(event);
      }}
      onPointerUp={() => setter.current?.release()}
      onClick={(event) => {
        const target = event.target as Element;
        if (target.closest(".live-aside")) return;
        const box = target.closest<HTMLInputElement>("input[type=checkbox]");
        if (box) {
          setter.current?.tick(Number(box.closest<HTMLElement>("li[data-line]")?.dataset.line));
          return;
        }
        const link = target.closest("a");
        if (link && (event.ctrlKey || event.metaKey)) return;
        if (link) event.preventDefault();
        // A mouse has already been answered when it went down.
        if (pointer.current !== "mouse") setter.current?.press(event);
      }}
    >
      <p className="live-head" aria-hidden="true" data-user-content="">
        <em>{running ?? deriveTitle(source)}</em>
        <span>{folio}</span>
      </p>
      <div ref={page} dir="ltr" className="live-page md-body md-theme-serif" dangerouslySetInnerHTML={{ __html: html }} />
      <div ref={marks} className="live-marks" aria-hidden="true" />
      <div ref={typed} className="live-typed" aria-hidden="true" translate="no" />
      <textarea
        ref={box}
        className="live-box"
        aria-label={label}
        defaultValue={source}
        wrap="off"
        rows={1}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        onInput={() => setter.current?.input()}
        onKeyDown={(event) => setter.current?.key(event.nativeEvent)}
        onKeyUp={() => setter.current?.moved()}
        onFocus={() => setter.current?.focus()}
        onBlur={() => setter.current?.blur()}
      />
      {children}
    </div>
  );
}
