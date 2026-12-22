"use client";

import { BookmarkPlus, Ellipsis, RotateCcw, Tag, Trash2 } from "lucide-react";
import { useEffect, useMemo } from "react";
import { t } from "@/i18n";
import { computeStats, formatCount } from "@/lib/markdown/stats";
import type { Reason, Version } from "@/lib/storage/history";
import { capital, clock, day } from "@/lib/when";
import { useLocale } from "@/use-locale";
import { Menu, MenuItem, MenuLine } from "../ui/menu";
import { keepVersion, nameVersion, removeVersion, restoreVersion } from "./actions";
import { closeDrawer, desk, useCell } from "./desk";
import { useTip } from "./toolbar";
import { useNow } from "./use-now";

const reasons: Record<Reason, string> = {
  asked: "Kept by hand",
  before: "Before a change",
  pause: "After a pause",
  elsewhere: "Written in another tab",
};

/** Earlier versions of the document that is open, newest first. */
export function Versions() {
  const language = useLocale();
  const { versions } = useCell(desk.history.shown);
  const compared = useCell(desk.compared);
  const now = useNow();
  const tip = useTip();
  // Another tab may have kept some since.
  useEffect(() => desk.history.again(), []);
  const days = useMemo(() => {
    const list: { name: string; versions: Version[] }[] = [];
    for (const version of versions) {
      const name = capital(day(version.at, now, language), language);
      const last = list.at(-1);
      if (last?.name === name) last.versions.push(version);
      else list.push({ name, versions: [version] });
    }
    return list;
  }, [versions, now, language]);

  return (
    <>
      <div className="docs-new">
        <button type="button" className="plate-button" onClick={() => void keepVersion()} data-tip={tip(t("Keep a version"), "mod+s")}>
          <BookmarkPlus size={18} aria-hidden="true" />
          {t("Keep a version")}
        </button>
      </div>
      {days.map(({ name, versions: ofDay }) => (
        <section className="folder" key={name}>
          <h3 className="day" translate="no">
            {name}
          </h3>
          <ul className="docs">
            {ofDay.map((version) => (
              <Row key={version.id} version={version} language={language} active={compared?.id === version.id} />
            ))}
          </ul>
        </section>
      ))}
      <p className="drawer-note">
        {versions.length === 0
          ? t("This list fills by itself while you write: a version before the first change, then one after every pause. Open one to see what has changed, word by word.")
          : t("Older versions are thinned out to one an hour, then one a day. Those with a name stay.")}
      </p>
    </>
  );
}

function Row({ version, language, active }: { version: Version; language: string; active: boolean }) {
  const words = useMemo(() => computeStats(version.content, language).words, [version, language]);
  const time = clock(version.at, language);
  return (
    <li className="doc" data-active={active || undefined}>
      <button
        type="button"
        className="doc-open"
        aria-current={active ? "true" : undefined}
        onClick={() => {
          desk.compared.set(version);
          closeDrawer();
        }}
      >
        <span className="doc-title">
          {version.name ? <span data-user-content="">{version.name}</span> : <span translate="no">{time}</span>}
        </span>
        <small translate="no">
          {version.name ? `${time}, ` : `${t(reasons[version.reason])}, `}
          {formatCount(words, "{count} word", "{count} words")}
        </small>
      </button>
      <Menu label={t("Actions for {title}", { title: version.name ?? time })} tip={t("More")} className="icon doc-more" align="end" face={<Ellipsis size={18} aria-hidden="true" />}>
        <MenuItem icon={<RotateCcw size={18} aria-hidden="true" />} onPick={() => void restoreVersion(version)}>
          {t("Restore this version")}
        </MenuItem>
        <MenuItem icon={<Tag size={18} aria-hidden="true" />} onPick={() => nameVersion(version)}>
          {version.name ? t("Change the name") : t("Name this version")}
        </MenuItem>
        <MenuLine />
        <MenuItem icon={<Trash2 size={18} aria-hidden="true" />} tone="bad" onPick={() => void removeVersion(version)}>
          {t("Delete")}
        </MenuItem>
      </Menu>
    </li>
  );
}
