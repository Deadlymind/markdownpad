"use client";

import { RotateCcw, Tag, X } from "lucide-react";
import { Fragment, type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { compare, fold, type Part, tally } from "@/lib/compare/diff";
import { directionOf } from "@/lib/direction";
import { formatCount } from "@/lib/markdown/stats";
import type { Version } from "@/lib/storage/history";
import { capital, clock, day } from "@/lib/when";
import { useLocale } from "@/use-locale";
import { nameVersion, restoreVersion } from "./actions";
import { desk, typedShows } from "./desk";
import { useNow } from "./use-now";

function Parts({ parts }: { parts: readonly Part[] }) {
  return parts.map(({ kind, text }, index) => {
    if (kind === "same") return <Fragment key={index}>{text}</Fragment>;
    const Mark = kind === "in" ? "ins" : "del";
    return <Mark key={index}>{text}</Mark>;
  });
}

/** An earlier version held against the text of now: what has come is marked, what has gone is struck out. */
export function Compare({ version, text }: { version: Version; text: string }) {
  const language = useLocale();
  const now = useNow();
  const parts = useMemo(() => compare(version.content, text), [version, text]);
  const { gone, come } = useMemo(() => tally(parts), [parts]);
  const stretches = useMemo(() => fold(parts), [parts]);
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), [version.id]);

  const when = `${capital(day(version.at, now, language), language)}, ${clock(version.at, language)}`;
  const same = gone + come === 0;
  const close = () => {
    desk.compared.set(null);
    // Back to the text, which could not have the focus until now.
    if (typedShows() && !matchMedia("(pointer: coarse)").matches) requestAnimationFrame(() => desk.writer.focus());
  };
  const press = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    close();
  };
  return (
    <section className="compare" aria-labelledby="compare-title" onKeyDown={press}>
      <header className="compare-head">
        <div>
          <h2 id="compare-title" ref={title} tabIndex={-1} data-user-content="">
            {version.name ?? when}
          </h2>
          <p>
            {version.name ? <span translate="no">{when}. </span> : null}
            {same ? (
              t("The text is the same as now.")
            ) : (
              <span translate="no">
                {t("Since then:")} {come > 0 ? <ins>{formatCount(come, "{count} word added", "{count} words added")}</ins> : null}
                {come > 0 && gone > 0 ? ", " : null}
                {gone > 0 ? <del>{formatCount(gone, "{count} word removed", "{count} words removed")}</del> : null}
              </span>
            )}
          </p>
        </div>
        <div className="compare-go">
          <button type="button" className="btn primary" disabled={same} onClick={() => void restoreVersion(version)}>
            <RotateCcw size={18} aria-hidden="true" />
            {t("Restore this version")}
          </button>
          <button type="button" className="btn" onClick={() => nameVersion(version)}>
            <Tag size={18} aria-hidden="true" />
            {version.name ? t("Change the name") : t("Name this version")}
          </button>
          <button type="button" className="btn quiet" onClick={close}>
            <X size={18} aria-hidden="true" />
            {t("Back to the text")}
          </button>
        </div>
      </header>
      <div className="compare-frame" tabIndex={0} role="region" aria-label={t("Differences")}>
        <div className="compare-text" data-user-content="" dir={directionOf(text || version.content)}>
          {stretches.map((stretch, index) =>
            stretch.kind === "parts" ? (
              <Parts key={index} parts={stretch.parts} />
            ) : open.has(index) ? (
              <Fragment key={index}>{stretch.text}</Fragment>
            ) : (
              <button key={index} type="button" className="compare-fold" dir="auto" onClick={() => setOpen(new Set([...open, index]))}>
                {formatCount(stretch.lines, "{count} line without a change", "{count} lines without a change")}
              </button>
            ),
          )}
        </div>
      </div>
    </section>
  );
}
