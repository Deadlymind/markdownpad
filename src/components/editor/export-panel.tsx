"use client";

import { CodeXml, FileCode, FileDown, FileText, LoaderCircle, Presentation, Printer, TextQuote, Type } from "lucide-react";
import { t } from "@/i18n";
import { printed, SendMenu } from "@/kit";
import { useLocale } from "@/use-locale";
import { Menu, MenuItem, MenuLine, MenuTitle } from "../ui/menu";
import { useCell } from "./desk";
import { asFile, leave, making } from "./exports";

/** A text file, for the apps that take one. */
const like = { name: "document.md", type: "text/markdown" };

/** Every way a document can leave, always behind the same button. */
export function ExportPanel({ className, above = false }: { className: string; above?: boolean }) {
  useLocale();
  const busy = useCell(making) !== null;
  const Icon = busy ? LoaderCircle : FileDown;
  return (
    <Menu
      panel
      above={above}
      label={t("Export")}
      align="end"
      className={className}
      menuClass="export"
      face={
        <>
          <Icon size={above ? 22 : 18} className={busy ? "spin" : undefined} aria-hidden="true" />
          <span>{t("Export")}</span>
        </>
      }
    >
      <MenuTitle>{t("Download")}</MenuTitle>
      <MenuItem icon={<FileText size={19} aria-hidden="true" />} note={t("The text itself, pictures included")} onPick={() => void leave("markdown")}>
        {t("Markdown file (.md)")}
      </MenuItem>
      <MenuItem icon={<FileCode size={19} aria-hidden="true" />} note={t("Opens anywhere, looks the same everywhere")} onPick={() => void leave("html")}>
        {t("Web page (.html)")}
      </MenuItem>
      <MenuItem icon={<Presentation size={19} aria-hidden="true" />} note={t("One file that shows itself, a slide for every ---")} onPick={() => void leave("slides")}>
        {t("Slides (.html)")}
      </MenuItem>
      <MenuItem icon={<Printer size={19} aria-hidden="true" />} keys={printed("mod+p").join(" ")} note={t("Laid out for paper, with page numbers")} onPick={() => void leave("print")}>
        {t("PDF or print…")}
      </MenuItem>
      <MenuLine />
      <MenuTitle>{t("Copy")}</MenuTitle>
      <MenuItem icon={<TextQuote size={19} aria-hidden="true" />} onPick={() => void leave("rich")}>
        {t("Rich text, for email and docs")}
      </MenuItem>
      <MenuItem icon={<CodeXml size={19} aria-hidden="true" />} onPick={() => void leave("source")}>
        {t("HTML source")}
      </MenuItem>
      <MenuItem icon={<Type size={19} aria-hidden="true" />} onPick={() => void leave("plain")}>
        {t("Markdown")}
      </MenuItem>
      <MenuLine />
      <SendMenu like={like} make={asFile} className="menu-item" />
    </Menu>
  );
}
