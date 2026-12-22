"use client";

import { BookType } from "lucide-react";
import { t } from "@/i18n";
import { PREVIEW_THEMES, settingsStore } from "@/lib/settings";
import { useLocale } from "@/use-locale";
import { Menu, MenuItem } from "../ui/menu";
import { useSettings } from "./desk";

/** How the page is set: like a book, like GitHub, or close together. */
export function LookMenu() {
  useLocale();
  const { previewTheme } = useSettings();
  return (
    <Menu label={t("Page style")} tip={t("Page style")} align="end" className="icon" face={<BookType size={18} strokeWidth={1.9} aria-hidden="true" />}>
      {PREVIEW_THEMES.map(({ value, label, hint }) => (
        <MenuItem key={value} radio checked={previewTheme === value} note={t(hint)} onPick={() => settingsStore.update({ previewTheme: value })}>
          {t(label)}
        </MenuItem>
      ))}
    </Menu>
  );
}
