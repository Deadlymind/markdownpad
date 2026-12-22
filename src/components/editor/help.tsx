"use client";

import { BookOpen, CircleHelp, Code2, Keyboard, Search, ShieldCheck } from "lucide-react";
import { t } from "@/i18n";
import { showPanel } from "@/kit";
import { siteConfig } from "@/lib/site";
import { MenuItem, MenuLine, MenuLink } from "../ui/menu";
import { openSample } from "./actions";
import { desk, withTyped } from "./desk";

export function FindItem() {
  return (
    <MenuItem icon={<Search size={18} aria-hidden="true" />} onPick={() => withTyped(() => desk.finder.open())}>
      {t("Find and replace")}
    </MenuItem>
  );
}

/** Where to look when something is unclear. */
export function HelpItems() {
  return (
    <>
      <MenuItem icon={<Keyboard size={18} aria-hidden="true" />} keys="?" onPick={() => showPanel("keys")}>
        {t("Keyboard shortcuts")}
      </MenuItem>
      <MenuItem icon={<BookOpen size={18} aria-hidden="true" />} onPick={() => void openSample()}>
        {t("Open the sample document")}
      </MenuItem>
      <MenuLine />
      <MenuLink href="/faq/" icon={<CircleHelp size={18} aria-hidden="true" />}>
        {t("FAQ")}
      </MenuLink>
      <MenuLink href="/privacy/" icon={<ShieldCheck size={18} aria-hidden="true" />}>
        {t("Privacy")}
      </MenuLink>
      <MenuLink href={siteConfig.source} icon={<Code2 size={18} aria-hidden="true" />}>
        {t("Source on GitHub")}
      </MenuLink>
    </>
  );
}
