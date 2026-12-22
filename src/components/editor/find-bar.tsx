"use client";

import { ArrowDown, ArrowUp, CaseSensitive, ChevronDown, ChevronRight, Regex, WholeWord, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import type { FindOptions } from "@/lib/editor/find";
import { formatCount } from "@/lib/markdown/stats";
import { getHistory } from "@/lib/storage/history";
import { useLocale } from "@/use-locale";
import { desk, useCell, useDoc } from "./desk";
import { ToolButton } from "./toolbar";

const options: readonly { id: keyof FindOptions; name: string; icon: typeof Regex }[] = [
  { id: "caseSensitive", name: "Match case", icon: CaseSensitive },
  { id: "wholeWord", name: "Whole word", icon: WholeWord },
  { id: "regex", name: "Regular expression", icon: Regex },
];

/** Takes the place of the toolbar while someone searches the document. */
export function FindBar() {
  const language = useLocale();
  const { finder } = desk;
  const { query, replacement, replacing, options: on, result, active, asked } = useCell(finder.state);
  const doc = useDoc();
  const field = useRef<HTMLInputElement>(null);
  const number = (value: number) => value.toLocaleString(language);

  // Asked for again, the field takes the focus again.
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, [asked]);

  const replaceAll = async () => {
    // One step to undo, and a version to come back to when that step is long gone.
    if (doc) await getHistory().keep(doc, "before").catch(() => false);
    const more = result.truncated ? "+" : "";
    const count = finder.replaceAll();
    if (count > 0) toast.success(formatCount(count, "Replaced {count}{more} match", "Replaced {count}{more} matches", { more }), { id: "replaced" });
  };
  const keys = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      finder.close();
    }
  };

  const none = query !== "" && result.matches.length === 0;
  return (
    <search className="find" onKeyDown={keys}>
      <div className="find-row">
        <button type="button" className="icon" aria-label={replacing ? t("Hide replace") : t("Show replace")} aria-expanded={replacing} data-tip={replacing ? t("Hide replace") : t("Show replace")} onClick={() => finder.setReplacing(!replacing)}>
          {replacing ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" className="turn" />}
        </button>
        <div className="find-field" data-none={none || undefined}>
          <input
            ref={field}
            type="text"
            aria-label={t("Find")}
            placeholder={t("Find")}
            value={query}
            data-user-content=""
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-invalid={result.error !== null}
            aria-describedby="find-count"
            onChange={(event) => finder.ask(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              finder.step(event.shiftKey);
            }}
          />
          <span id="find-count" className="find-count" role="status" translate="no">
            {result.error ? t("Invalid pattern") : query === "" ? "" : none ? t("No results") : t("{current} of {total}", { current: number(active + 1), total: number(result.matches.length) + (result.truncated ? "+" : "") })}
          </span>
        </div>
        <ToolButton name="Previous match" icon={ArrowUp} keys="shift+enter" onPress={() => finder.step(true)} />
        <ToolButton name="Next match" icon={ArrowDown} keys="enter" onPress={() => finder.step()} />
        <span className="tools-line w1" />
        {options.map(({ id, name, icon }) => (
          <ToolButton key={id} name={name} icon={icon} className="w1" pressed={on[id]} onPress={() => finder.setOption(id, !on[id])} />
        ))}
        <ToolButton name="Close find" icon={X} keys="esc" className="find-close" onPress={() => finder.close()} />
      </div>
      {result.error ? <p className="find-error">{/bracket|paren|group|unterminated/i.test(result.error) ? t("Check that all brackets and parentheses are paired.") : t("Check the syntax of your regular expression.")}</p> : null}
      {replacing ? (
        <div className="find-row">
          <div className="find-field find-with">
            <input
              type="text"
              aria-label={t("Replace with")}
              placeholder={t("Replace with")}
              value={replacement}
              data-user-content=""
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              onChange={(event) => finder.setReplacement(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                event.preventDefault();
                if (event.ctrlKey || event.metaKey) void replaceAll();
                else finder.replace();
              }}
            />
          </div>
          <button type="button" className="btn small" disabled={none || query === ""} onClick={() => finder.replace()}>
            {t("Replace")}
          </button>
          <button type="button" className="btn small" disabled={none || query === ""} onClick={() => void replaceAll()}>
            {t("Replace all")}
          </button>
        </div>
      ) : null}
    </search>
  );
}
