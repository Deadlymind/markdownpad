"use client";

import { Check, CircleHelp, Ellipsis, TriangleAlert } from "lucide-react";
import { t } from "@/i18n";
import { computeStats, formatCount, formatReadingTime } from "@/lib/markdown/stats";
import { useLocale } from "@/use-locale";
import { Menu } from "../ui/menu";
import { desk, useCell, useDocs } from "./desk";
import { HelpItems } from "./help";

/** A selection longer than this is not counted word by word on every move. */
const MOST = 100_000;

export function Status() {
  const language = useLocale();
  const { persistent, failing, saving } = useDocs();
  const caret = useCell(desk.writer.caret);
  const stats = useCell(desk.stats);
  const number = (value: number) => value.toLocaleString(language);

  const selected = caret.end - caret.start;
  const passage = selected > 0 && selected < MOST ? computeStats(desk.writer.state().value.slice(caret.start, caret.end)) : null;
  const letters = formatCount(passage?.characters ?? selected, "{count} char selected", "{count} chars selected");
  const lost = !persistent ? t("Not saved: storage is blocked") : failing ? t("The last change could not be saved") : null;

  return (
    <footer className="status">
      {lost ? (
        // Only this is read out. The other changes with every pause.
        <p key="lost" className="status-saved" data-lost="" role="alert">
          <TriangleAlert size={16} aria-hidden="true" />
          <span>{lost}</span>
        </p>
      ) : (
        <p key="kept" className="status-saved">
          {saving ? <Ellipsis size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
          <span>{saving ? t("Saving…") : t("Saved in this browser")}</span>
        </p>
      )}
      <p className="status-place" translate="no">
        {selected > 0
          ? passage
            ? `${formatCount(passage.words, "{count} word", "{count} words")}, ${letters}`
            : letters
          : t("Ln {line}, Col {column}", { line: number(caret.line), column: number(caret.column) })}
      </p>
      <p className="status-count" translate="no" title={`${formatCount(stats.characters, "{count} character", "{count} characters")}, ${formatCount(stats.lines, "{count} line", "{count} lines")}`}>
        <span>{formatCount(stats.words, "{count} word", "{count} words")}</span>
        <span className="status-more">{formatCount(stats.characters, "{count} character", "{count} characters")}</span>
        <span className="status-more">{formatCount(stats.lines, "{count} line", "{count} lines")}</span>
        {stats.readingMinutes > 0 ? <span className="status-time">{formatReadingTime(stats.readingMinutes)}</span> : null}
      </p>
      <Menu label={t("Help")} tip={t("Help")} above align="end" className="status-help" face={<CircleHelp size={18} aria-hidden="true" />}>
        <HelpItems />
      </Menu>
    </footer>
  );
}
