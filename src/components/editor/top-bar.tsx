"use client";

import { Ellipsis, PanelLeft } from "lucide-react";
import Link from "next/link";
import { LanguageMenu } from "@/app/language";
import { t } from "@/i18n";
import { LoadoutButton } from "@/kit";
import type { Doc } from "@/lib/storage/doc-store";
import { useLocale } from "@/use-locale";
import { Mark } from "../site/mark";
import { ThemeButton } from "../site/theme-button";
import { Menu, MenuLine } from "../ui/menu";
import { desk, setView, toggleDrawer, useCell, useNarrow, useSettings, useTight } from "./desk";
import { ExportPanel } from "./export-panel";
import { FindItem, HelpItems } from "./help";
import { SettingsForm, SettingsPanel } from "./settings-panel";
import { TitleField } from "./title-field";
import { tipOf } from "./toolbar";
import { views } from "./views";

export function TopBar({ doc }: { doc?: Doc }) {
  const narrow = useNarrow();
  return (
    <header className="desk-bar">
      <Link href="/" className="brand" aria-label="MarkdownPad home">
        <Mark size={narrow ? 26 : 28} />
        <span translate="no">MarkdownPad</span>
      </Link>
      {narrow ? null : <DrawerButton />}
      {doc ? <TitleField doc={doc} /> : <span className="title-field" />}
      {narrow ? <MorePanel /> : <WideTools />}
      <LoadoutButton className="icon" />
    </header>
  );
}

function DrawerButton() {
  useLocale();
  const { sidebarOpen, quiet } = useSettings();
  const tight = useTight();
  const over = useCell(desk.drawer);
  const open = tight ? over : sidebarOpen && !quiet;
  return (
    <button type="button" className="desk-button" aria-expanded={open} aria-label={t("Documents")} data-tip={t("Documents")} onClick={toggleDrawer}>
      <PanelLeft size={19} aria-hidden="true" className="turn" />
      <span>{t("Documents")}</span>
    </button>
  );
}

function WideTools() {
  useLocale();
  const { viewMode } = useSettings();
  return (
    <>
      <div className="views" role="group" aria-label={t("View")}>
        {views.map(({ mode, name, icon: Icon, keys }) => (
          <button key={mode} type="button" className="view" aria-pressed={viewMode === mode} aria-label={t(name)} data-tip={tipOf(t(name), keys)} onClick={() => setView(mode)}>
            <Icon size={18} aria-hidden="true" />
            <span>{t(name)}</span>
          </button>
        ))}
      </div>
      <ExportPanel className="desk-export" />
      <div className="desk-tools">
        <SettingsPanel />
        <LanguageMenu />
        <ThemeButton />
      </div>
    </>
  );
}

/** What has no room at the top of a phone. */
function MorePanel() {
  useLocale();
  return (
    <Menu panel label={t("More")} tip={t("More")} align="end" className="icon" menuClass="settings" face={<Ellipsis size={22} aria-hidden="true" />}>
      <FindItem />
      <MenuLine />
      <SettingsForm>
        <div className="setting-group">
          <div className="setting">
            <span>{t("Language")}</span>
            <LanguageMenu />
          </div>
          <div className="setting">
            <span>{t("Theme")}</span>
            <ThemeButton />
          </div>
        </div>
      </SettingsForm>
      <MenuLine />
      <HelpItems />
    </Menu>
  );
}
