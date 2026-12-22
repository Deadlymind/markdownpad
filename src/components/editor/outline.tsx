"use client";

import { t } from "@/i18n";
import type { Heading } from "@/lib/markdown/engine";
import { useLocale } from "@/use-locale";
import { closeDrawer, desk, typedShows, useCell, useSides } from "./desk";

/** The headings, with their signs hanging in the margin. */
export function Outline() {
  useLocale();
  const headings = useCell(desk.page.headings);
  const { line } = useCell(desk.writer.caret);
  const { typed } = useSides();
  if (headings.length === 0) {
    return (
      <p className="drawer-empty">
        {t("The headings of the document appear here. A line that starts with # is one.")}
      </p>
    );
  }
  const here = typed ? headings.findLastIndex((heading) => heading.line < line) : -1;

  const go = (heading: Heading) => {
    closeDrawer();
    if (typedShows()) {
      desk.sync.use("typed");
      desk.writer.goTo(heading.line);
      if (!matchMedia("(pointer: coarse)").matches) desk.writer.focus();
    }
    desk.page.goTo(heading.slug);
  };
  return (
    <nav aria-label={t("Document outline")}>
      <ol className="outline">
        {headings.map((heading, index) => (
          <li key={heading.slug}>
            <button type="button" data-level={heading.level} aria-current={index === here ? "location" : undefined} onClick={() => go(heading)}>
              <span className="outline-sign" aria-hidden="true" translate="no">
                {"#".repeat(heading.level)}
              </span>
              <span data-user-content={heading.text ? "" : undefined}>{heading.text || t("(empty heading)")}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
