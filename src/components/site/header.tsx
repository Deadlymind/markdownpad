"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LanguageMenu } from "@/app/language";
import { LoadoutButton } from "@/kit";
import { pages } from "@/lib/site";
import { Mark } from "./mark";
import { ThemeButton } from "./theme-button";

export function Header() {
  const path = usePathname();
  return (
    <header className="site-header" data-over={path === "/" ? "" : undefined}>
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
        <LanguageMenu />
        <ThemeButton />
        <LoadoutButton className="icon" />
      </div>
    </header>
  );
}
