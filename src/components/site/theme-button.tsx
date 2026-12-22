"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Menu, MenuItem } from "../ui/menu";

export function ThemeButton() {
  useLocale();
  const { theme, setTheme } = useTheme();
  const names = { light: t("Light"), dark: t("Dark"), system: t("System") };
  return (
    <Menu
      label={t("Change theme")}
      tip={t("Change theme")}
      className="icon"
      align="end"
      face={
        <>
          <Sun size={20} aria-hidden="true" className="when-light" />
          <Moon size={20} aria-hidden="true" className="when-dark" />
        </>
      }
    >
      {(close) =>
        (["light", "dark", "system"] as const).map((one) => (
          <MenuItem
            key={one}
            radio
            checked={(theme ?? "system") === one}
            onPick={() => {
              setTheme(one);
              close();
            }}
          >
            {names[one]}
          </MenuItem>
        ))
      }
    </Menu>
  );
}
