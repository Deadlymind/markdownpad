"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

import type { RefObject } from "react";
import { ArrowDown, ArrowUp, CaseSensitive, ChevronRight, Regex, WholeWord, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { FindOptions, FindResult } from "@/lib/editor/find";
import { cn } from "@/lib/utils";

export type FindState = {
  open: boolean;
  showReplace: boolean;
  query: string;
  replacement: string;
  options: FindOptions;
  active: number;
  /** Bumped whenever the active match should be scrolled into view. */
  revealToken: number;
};

type Props = {
  state: FindState;
  result: FindResult;
  queryRef: RefObject<HTMLInputElement | null>;
  onChange(patch: Partial<FindState>): void;
  onStep(direction: 1 | -1): void;
  onReplace(): void;
  onReplaceAll(): void;
  onClose(): void;
};

function patternHint(message: string, lang: string) {
  if (lang === "en") return message;
  if (/unterminated (?:group|character class)|unmatched|missing closing/i.test(message)) {
    return t("Check that all brackets and parentheses are paired.");
  }
  return t("Check the syntax of your regular expression.");
}

const field =
  "h-7 w-full min-w-0 rounded-md border border-input bg-background px-2 font-mono text-[13px] outline-none placeholder:font-sans placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";

function OptionToggle({ label, pressed, onToggle, children }: { label: string; pressed: boolean; onToggle(): void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-pressed={pressed}
          onClick={onToggle}
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 [&_svg]:size-4",
            pressed && "bg-brand text-brand-foreground hover:bg-brand hover:text-brand-foreground",
          )}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function FindBar({ state, result, queryRef, onChange, onStep, onReplace, onReplaceAll, onClose }: Props) {
  const lang = useLocale();
  const count = result.matches.length;
  const setOption = (key: keyof FindOptions) => onChange({ options: { ...state.options, [key]: !state.options[key] }, active: 0 });
  const status = result.error
    ? t("Invalid pattern")
    : !state.query
      ? ""
      : count === 0
        ? t("No results")
        : t("{current} of {total}", { current: Math.min(state.active + 1, count).toLocaleString(lang), total: count.toLocaleString(lang) + (result.truncated ? "+" : "") });

  return (
    <div
      role="search"
      aria-label="Find and replace"
      className="flex shrink-0 gap-1.5 border-b bg-muted/40 px-2 py-1.5"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={state.showReplace ? "Hide replace" : "Show replace"}
            aria-expanded={state.showReplace}
            onClick={() => onChange({ showReplace: !state.showReplace })}
            className="flex w-5 shrink-0 items-center justify-center self-stretch rounded text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <ChevronRight className={cn("size-4 transition-transform", state.showReplace && "rotate-90")} />
          </button>
        </TooltipTrigger>
        <TooltipContent>Toggle replace</TooltipContent>
      </Tooltip>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <div className="relative min-w-[min(13rem,100%)] flex-1 sm:max-w-sm">
            <input
              ref={queryRef}
              type="text"
              className={cn(field, "pe-[84px]", result.error && "border-destructive")}
              placeholder="Find"
              aria-label="Find"
              aria-invalid={result.error ? true : undefined}
              spellCheck={false}
              autoComplete="off"
              value={state.query}
              onChange={(event) => onChange({ query: event.target.value, active: 0, revealToken: state.revealToken + 1 })}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  onStep(event.shiftKey ? -1 : 1);
                }
              }}
            />
            <div className="absolute inset-y-0 end-1 flex items-center gap-0.5">
              <OptionToggle label="Match case" pressed={state.options.caseSensitive} onToggle={() => setOption("caseSensitive")}>
                <CaseSensitive />
              </OptionToggle>
              <OptionToggle label="Whole word" pressed={state.options.wholeWord} onToggle={() => setOption("wholeWord")}>
                <WholeWord />
              </OptionToggle>
              <OptionToggle label="Regular expression" pressed={state.options.regex} onToggle={() => setOption("regex")}>
                <Regex />
              </OptionToggle>
            </div>
          </div>
          <div className="flex min-w-[min(13rem,100%)] flex-1 items-center gap-1.5">
          <span
            className={cn("tabular min-w-0 break-words text-xs text-muted-foreground", (result.error || (state.query && count === 0)) && "text-destructive")}
            role="status"
            translate="no"
            aria-live="polite"
            title={result.error ? `${t("Invalid pattern")} — ${patternHint(result.error, lang)}` : undefined}
          >
            {status}
          </span>
          <Button variant="ghost" size="icon-sm" aria-label="Previous match" disabled={count === 0} onClick={() => onStep(-1)}>
            <ArrowUp />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Next match" disabled={count === 0} onClick={() => onStep(1)}>
            <ArrowDown />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Close find" className="ms-auto" onClick={onClose}>
            <X />
          </Button>
          </div>
        </div>

        {state.showReplace && (
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <input
              type="text"
              className={cn(field, "min-w-[min(13rem,100%)] flex-1 sm:max-w-sm")}
              placeholder="Replace with"
              aria-label="Replace with"
              spellCheck={false}
              autoComplete="off"
              value={state.replacement}
              onChange={(event) => onChange({ replacement: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (event.ctrlKey || event.metaKey) onReplaceAll();
                  else onReplace();
                }
              }}
            />
            <Button variant="outline" size="sm" disabled={count === 0} onClick={onReplace}>
              Replace
            </Button>
            <Button variant="outline" size="sm" disabled={count === 0} onClick={onReplaceAll}>
              Replace all
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
