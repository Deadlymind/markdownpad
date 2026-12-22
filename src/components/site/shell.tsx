"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { Kit } from "@/kit";
import { pages } from "@/lib/site";
import { Tips } from "../ui/tips";

const everywhere = [{ href: "/", title: "Home" }, ...pages];

export function Shell({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
      {/* Ctrl+K makes a link here, so the palette has a key of its own. */}
      <Kit app="markdownpad" pages={everywhere} paletteKey="mod+shift+p" />
      <Tips />
    </ThemeProvider>
  );
}
