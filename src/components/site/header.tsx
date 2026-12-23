"use client";

import { Menu as MenuIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LanguageMenu } from "@/app/language";
import { DesignSwitch } from "@/design/DesignSwitch";
import { t } from "@/i18n";
import { LoadoutButton } from "@/kit";
import { pages } from "@/lib/site";
import { useLocale } from "@/use-locale";
import { Menu, MenuLine, MenuLink } from "../ui/menu";
import { Mark } from "./mark";
import { ThemeButton } from "./theme-button";

export function Header() {
  useLocale();
  const path = usePathname();
  return (
    <header className="site-header">
      <Link href="/" className="brand" aria-label="MarkdownPad home">
        <Mark />
        <span translate="no">MarkdownPad</span>
      </Link>
      <nav aria-label="Main">
        {pages.map(({ href, title }) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
            {title}
          </Link>
        ))}
      </nav>
      <div className="site-tools">
        <DesignSwitch here="new" />
        <LanguageMenu />
        <ThemeButton />
        <Menu panel label={t("Menu")} tip={t("Menu")} className="icon site-pages" align="end" face={<MenuIcon size={21} aria-hidden="true" />}>
          {pages.map(({ href, title }) => (
            <MenuLink key={href} href={href} current={path === href}>
              {title}
            </MenuLink>
          ))}
          <MenuLine />
          <DesignSwitch here="new" row className="menu-item" />
        </Menu>
        <LoadoutButton className="icon" />
      </div>
    </header>
  );
}
