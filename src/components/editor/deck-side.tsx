"use client";

import { Maximize } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { t } from "@/i18n";
import { directionOf } from "@/lib/direction";
import { cutAtHeadings, slideAt, STAGE } from "@/lib/markdown/stage";
import { formatCount } from "@/lib/markdown/stats";
import type { Doc } from "@/lib/storage/doc-store";
import { useLocale } from "@/use-locale";
import { desk, typedShows, useCell, useSettings, useSides } from "./desk";
import { LookMenu } from "./look-menu";
import { Show } from "./show";
import { Stage } from "./stage";
import { useSlides } from "./use-slides";

/** The document as slides, one under the other. The one the caret is in is marked. */
export function DeckSide({ doc }: { doc: Doc }) {
  const language = useLocale();
  const { previewTheme } = useSettings();
  const { typed } = useSides();
  const { line } = useCell(desk.writer.caret);
  const headings = useCell(desk.page.headings);
  const slides = useSlides(doc);
  const list = useRef<HTMLOListElement>(null);
  const count = slides?.length ?? 0;
  const now = typed ? slideAt(slides ?? [], line - 1) : -1;
  const dir = directionOf(doc.content);
  const number = (value: number) => value.toLocaleString(language);

  // Every slide is as wide as the list, so one number does for all of them.
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const measured = new ResizeObserver(([{ contentRect }]) => element.style.setProperty("--scale", String(contentRect.width / STAGE.width)));
    measured.observe(element);
    return () => measured.disconnect();
  }, []);

  useEffect(() => {
    list.current?.children[now]?.scrollIntoView({ block: "nearest" });
  }, [now, count]);

  const open = (index: number, lineOfSlide: number) => {
    if (!typedShows()) {
      desk.showing.set(index);
      return;
    }
    desk.writer.goTo(lineOfSlide);
    if (!matchMedia("(pointer: coarse)").matches) desk.writer.focus();
  };

  const cut = () => desk.writer.run(({ value }) => ({ from: 0, to: value.length, insert: cutAtHeadings(value, headings), selStart: 0, selEnd: 0 }), { stay: true });

  return (
    <div className="deck-side">
      <div className="running-head">
        <p className="running-title" translate="no">
          {count === 0 ? null : typed ? t("Slide {number} of {count}", { number: number(now + 1), count: number(count) }) : formatCount(count, "{count} slide", "{count} slides")}
        </p>
        <button type="button" className="btn small" disabled={count === 0} onClick={() => desk.showing.set(Math.max(0, now))}>
          <Maximize size={16} aria-hidden="true" />
          {t("Show full screen")}
        </button>
        <LookMenu />
      </div>
      <div className="deck-frame" role="region" aria-label={t("Slides")} tabIndex={0}>
        <ol className="deck-list" ref={list}>
          {slides?.map((slide, index) => (
            <li key={index} className="slide" data-now={index === now || undefined}>
              <Stage html={slide.html} cover={slide.cover} theme={previewTheme} dir={dir} still />
              <p className="slide-full">{t("Not everything fits on this slide. Put three dashes where the next one should start.")}</p>
              <button
                type="button"
                className="slide-pick"
                aria-current={index === now ? "true" : undefined}
                aria-label={slide.title ? t("Slide {number}: {title}", { number: number(index + 1), title: slide.title }) : t("Slide {number}", { number: number(index + 1) })}
                onClick={() => open(index, slide.line)}
                onDoubleClick={() => desk.showing.set(index)}
              />
              <span className="slide-number" aria-hidden="true" translate="no">
                {number(index + 1)}
              </span>
            </li>
          ))}
        </ol>
        {slides && count < 2 ? (
          <div className="deck-hint">
            <p>{t("Three dashes on a line of their own start a new slide.")}</p>
            {headings.length > 1 ? (
              <button type="button" className="btn" onClick={cut}>
                {t("Start a new slide at each heading")}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {slides && count > 0 ? <Show slides={slides} theme={previewTheme} dir={dir} /> : null}
    </div>
  );
}
