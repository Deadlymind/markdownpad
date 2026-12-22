"use client";

import { Settings2 } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { t } from "@/i18n";
import { settingsStore, SIZES, type Switch } from "@/lib/settings";
import { useLocale } from "@/use-locale";
import { Menu } from "../ui/menu";
import { useSettings } from "./desk";

const writing: readonly [Switch, string][] = [
  ["focusParagraph", "Dim everything but the paragraph"],
  ["typewriter", "Keep the line I write in the middle"],
  ["spellcheck", "Spell check in the editor"],
  ["convertPaste", "Convert pasted rich text to Markdown"],
];
const reading: readonly [Switch, string][] = [
  ["syncScroll", "Synchronised scrolling"],
  ["math", "Maths with $…$ (KaTeX)"],
  ["mermaid", "Mermaid diagrams"],
];

export function SettingsPanel() {
  useLocale();
  return (
    <Menu panel label={t("Settings")} tip={t("Settings")} align="end" className="icon" menuClass="settings" face={<Settings2 size={20} aria-hidden="true" />}>
      <SettingsForm />
    </Menu>
  );
}

/** The same settings, in the panel at the top and in the one for phones. */
export function SettingsForm({ children }: { children?: ReactNode }) {
  useLocale();
  return (
    <>
      <fieldset className="setting-group">
        <legend>{t("While writing")}</legend>
        <Size />
        {writing.map(([name, words]) => (
          <Toggle key={name} name={name}>
            {t(words)}
          </Toggle>
        ))}
      </fieldset>
      <fieldset className="setting-group">
        <legend>{t("On the page")}</legend>
        {reading.map(([name, words]) => (
          <Toggle key={name} name={name}>
            {t(words)}
          </Toggle>
        ))}
      </fieldset>
      {children}
    </>
  );
}

function Toggle({ name, children }: { name: Switch; children: ReactNode }) {
  const settings = useSettings();
  return (
    <label className="setting">
      <span>{children}</span>
      <input type="checkbox" role="switch" checked={settings[name]} onChange={(event) => settingsStore.turn(name, event.target.checked)} />
    </label>
  );
}

function Size() {
  const { editorFontSize } = useSettings();
  const id = useId();
  /** What stands in the number field while someone types in it, which is not always a size yet. */
  const [draft, setDraft] = useState<string | null>(null);
  const set = (value: number) => {
    if (value >= SIZES.min && value <= SIZES.max) settingsStore.update({ editorFontSize: value });
  };
  return (
    <div className="setting setting-size">
      <label htmlFor={id}>{t("Size of the typed text")}</label>
      <span>
        <input id={id} type="range" min={SIZES.min} max={SIZES.max} value={editorFontSize} onChange={(event) => set(event.target.valueAsNumber)} data-first="" />
        <input
          type="number"
          min={SIZES.min}
          max={SIZES.max}
          value={draft ?? editorFontSize}
          aria-label={t("Size in pixels")}
          onChange={(event) => {
            setDraft(event.target.value);
            set(event.target.valueAsNumber);
          }}
          onBlur={() => setDraft(null)}
        />
      </span>
    </div>
  );
}
