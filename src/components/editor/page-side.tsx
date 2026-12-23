"use client";

import { type MouseEvent, useLayoutEffect, useRef } from "react";
import { t } from "@/i18n";
import { toggleTaskAtLine } from "@/lib/editor/commands";
import { formatReadingTime } from "@/lib/markdown/stats";
import type { Doc } from "@/lib/storage/doc-store";
import { templates } from "@/lib/templates";
import { useLocale } from "@/use-locale";
import { fill } from "./actions";
import { desk, useCell, useSettings, withTyped } from "./desk";
import { followLink } from "./links";
import { LookMenu } from "./look-menu";
import { Missing } from "./missing";

/** The source line a part of the page was made from. */
const lineOf = (target: Element): number | null => {
  const line = target.closest<HTMLElement>("[data-line]")?.dataset.line;
  return line === undefined ? null : Number(line);
};

/** Ticks a box in the text the page was made from. Caret and scroll stay where they are. */
const tick = (line: number): boolean =>
  desk.writer.run(
    (state) => {
      const edit = toggleTaskAtLine(state.value, line);
      return edit && { ...edit, selStart: state.start, selEnd: state.end };
    },
    { stay: true },
  );

/** The side where the document stands as a finished page. */
export function PageSide({ doc }: { doc: Doc }) {
  useLocale();
  const { previewTheme } = useSettings();
  const { readingMinutes } = useCell(desk.stats);
  const chapter = useCell(desk.page.chapter);
  const missing = useCell(desk.page.missing);
  const frame = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (frame.current && body.current ? desk.page.attach(frame.current, body.current) : undefined), []);

  const click = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.matches(".task-list-item-checkbox")) {
      const line = lineOf(event.target);
      if (line === null || !tick(line)) event.preventDefault();
      return;
    }
    // Footnotes and links to headings move the page, not the address.
    followLink(event, (place) => desk.page.goTo(place, !matchMedia("(prefers-reduced-motion: reduce)").matches));
  };

  /** From a word on the page to the line it is written on. */
  const lookUp = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target instanceof Element) || event.target.closest("a, area, input, summary, button")) return;
    const line = lineOf(event.target);
    if (line === null) return;
    withTyped(() => {
      desk.sync.use("typed");
      desk.writer.goTo(line);
      desk.writer.focus();
    });
  };

  return (
    <div className="page-side">
      <div className="running-head">
        {/* As in a book, where nothing stands above the first page of the first chapter. */}
        <p className="running-title" data-user-content="">
          {chapter === null ? null : <span key={chapter}>{chapter || doc.title}</span>}
        </p>
        <p className="running-time" translate="no">
          {readingMinutes > 0 ? formatReadingTime(readingMinutes) : null}
        </p>
        <LookMenu />
      </div>
      <div className="page-frame" ref={frame} role="region" aria-label={t("Preview")} tabIndex={0}>
        <div ref={body} className={`md-body md-theme-${previewTheme}`} data-preview="" translate="no" onClick={click} onDoubleClick={lookUp} />
        {missing ? <Missing /> : doc.content.trim() === "" ? <Beginnings /> : null}
      </div>
    </div>
  );
}

/** What an empty page offers instead of nothing. */
function Beginnings() {
  return (
    <div className="beginnings">
      <h2>{t("An empty page. Write on it, or start with")}</h2>
      <ul>
        {templates.map(({ id, title, note, make }) => (
          <li key={id}>
            <button type="button" onClick={() => fill(make())}>
              <span>{t(title)}</span>
              <small>{t(note)}</small>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
