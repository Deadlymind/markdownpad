"use client";

import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { formatCount } from "@/lib/markdown/stats";
import { useLocale } from "@/use-locale";
import { Copy, Download, FilePlus2, FolderOpen, HardDrive, MoreHorizontal, PencilLine, Search, Sparkles, Trash2, TriangleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Heading } from "@/lib/markdown/engine";
import type { SidebarTab } from "@/lib/settings";
import type { Doc } from "@/lib/storage/doc-store";
import { cn } from "@/lib/utils";
import { useNow } from "./hooks";

type Props = {
  docs: Doc[];
  activeId: string | null;
  headings: Heading[];
  tab: SidebarTab;
  persistent: boolean;
  onTab(tab: SidebarTab): void;
  onSelect(id: string): void;
  /** Opens a document from a search result, with the search term highlighted in the editor. */
  onSelectResult(id: string, query: string): void;
  onNew(): void;
  onOpenFiles(): void;
  onSample(): void;
  onRename(id: string, title: string): void;
  onDuplicate(id: string): void;
  onDownload(id: string): void;
  onDelete(id: string): void;
  onHeading(heading: Heading): void;
};

function relativeTime(now: number, then: number, format: Intl.RelativeTimeFormat, lang: string): string {
  if (!now) return "";
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 60) return t("just now");
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return lang === "en" ? `${minutes} min ago` : format.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return lang === "en" ? `${hours} h ago` : format.format(-hours, "hour");
  const days = Math.round(hours / 24);
  if (days < 7) return lang === "en" ? `${days} d ago` : format.format(-days, "day");
  const date = new Date(then);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(lang, { day: "numeric", month: "short", year: sameYear ? undefined : "numeric" });
}

type Hit = { doc: Doc; count: number; before: string; match: string; after: string };

function search(docs: Doc[], rawQuery: string): Hit[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];
  const hits: Hit[] = [];
  for (const doc of docs) {
    const haystack = doc.content.toLowerCase();
    let count = 0;
    let first = -1;
    for (let index = haystack.indexOf(query); index !== -1 && count < 999; index = haystack.indexOf(query, index + query.length)) {
      if (first === -1) first = index;
      count++;
    }
    if (count === 0 && !doc.title.toLowerCase().includes(query)) continue;
    if (first === -1) {
      hits.push({ doc, count: 0, before: doc.content.slice(0, 80).replace(/\s+/g, " "), match: "", after: "" });
      continue;
    }
    const start = Math.max(0, first - 28);
    hits.push({
      doc,
      count,
      before: (start > 0 ? "…" : "") + doc.content.slice(start, first).replace(/\s+/g, " "),
      match: doc.content.slice(first, first + query.length),
      after: doc.content.slice(first + query.length, first + query.length + 60).replace(/\s+/g, " "),
    });
  }
  return hits;
}

function preview(content: string): string {
  const text = content
    .replace(/^#{1,6}\s.*$/m, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/[#*_`>~[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.slice(0, 90);
}

export function Sidebar(props: Props) {
  const lang = useLocale();
  const timeFormat = useMemo(() => new Intl.RelativeTimeFormat(lang, { style: "short" }), [lang]);
  const { docs, activeId, headings, tab, persistent } = props;
  const [query, setQuery] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const now = useNow();
  const hits = useMemo(() => search(docs, query), [docs, query]);
  const searching = query.trim() !== "";
  const minLevel = headings.length > 0 ? Math.min(...headings.map((h) => h.level)) : 1;

  const commitRename = (id: string, value: string) => {
    setRenaming(null);
    // Leaving the field without a change must not freeze a title that follows the first heading.
    if (docs.find((d) => d.id === id)?.title === value.trim()) return;
    props.onRename(id, value);
  };

  const row = (doc: Doc, hit?: Hit) => {
    const active = doc.id === activeId;
    return (
      <li key={doc.id} className="group/doc relative">
        {renaming === doc.id ? (
          <div className="px-2 py-1.5">
            <input
              autoFocus
              defaultValue={doc.title}
              aria-label="Document title"
              className="h-7 w-full rounded-md border border-ring bg-background px-2 text-sm outline-none ring-2 ring-ring/40"
              onFocus={(event) => event.currentTarget.select()}
              onBlur={(event) => commitRename(doc.id, event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") commitRename(doc.id, event.currentTarget.value);
                else if (event.key === "Escape") setRenaming(null);
              }}
            />
          </div>
        ) : (
          <>
            <button
              type="button"
              aria-current={active ? "true" : undefined}
              onClick={() => (hit && hit.count > 0 ? props.onSelectResult(doc.id, query.trim()) : props.onSelect(doc.id))}
              className={cn(
                "flex w-full flex-col gap-0.5 rounded-md border border-transparent py-2 pe-9 ps-3 text-start outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring/60",
                active && "border-border bg-card shadow-xs hover:bg-card",
              )}
            >
              <span className="flex items-center gap-2">
                {active && <span className="h-3.5 w-1 shrink-0 rounded-full bg-brand" aria-hidden="true" />}
                <span translate="no" className="truncate text-sm font-medium">{doc.title}</span>
              </span>
              {hit ? (
                <span translate="no" className="line-clamp-2 text-xs break-words text-muted-foreground">
                  {hit.before}
                  {hit.match && <mark className="rounded-xs bg-brand/60 px-0.5 text-foreground">{hit.match}</mark>}
                  {hit.after}
                </span>
              ) : (
                <span className="truncate text-xs text-muted-foreground">{preview(doc.content) ? <bdi translate="no">{preview(doc.content)}</bdi> : "Empty document"}</span>
              )}
              <span translate="no" className="tabular text-[11px] text-muted-foreground/80">
                {hit && hit.count > 0 ? `${formatCount(hit.count, "{count} match", "{count} matches")} · ` : ""}
                {relativeTime(now, doc.updatedAt, timeFormat, lang)}
              </span>
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  translate="no"
                  aria-label={t("Actions for {title}", { title: doc.title })}
                  className="absolute top-1.5 end-1.5 opacity-0 group-focus-within/doc:opacity-100 group-hover/doc:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:opacity-100"
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-44" onCloseAutoFocus={(event) => event.preventDefault()}>
                <DropdownMenuItem onSelect={() => setRenaming(doc.id)}>
                  <PencilLine /> Rename
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => props.onDuplicate(doc.id)}>
                  <Copy /> Duplicate
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => props.onDownload(doc.id)}>
                  <Download /> Download .md
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => props.onDelete(doc.id)}>
                  <Trash2 /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </li>
    );
  };

  return (
    <Tabs value={tab} onValueChange={(value) => props.onTab(value as SidebarTab)} className="flex h-full min-h-0 flex-col gap-0 bg-sidebar text-sidebar-foreground">
      <div className="flex shrink-0 items-center gap-1 border-b px-2 py-1.5">
        <TabsList className="h-8 flex-1">
          <TabsTrigger value="documents" className="flex-1 text-xs">
            Documents
          </TabsTrigger>
          <TabsTrigger value="outline" className="flex-1 text-xs">
            Outline
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="documents" className="flex min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-1 px-2 pt-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 start-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search all documents"
              aria-label="Search all documents"
              className="h-8 w-full rounded-md border border-input bg-background pr-7 pl-7 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 [&::-webkit-search-cancel-button]:hidden"
            />
            {searching && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="absolute top-1/2 end-1.5 flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="New document" onClick={props.onNew}>
                <FilePlus2 />
              </Button>
            </TooltipTrigger>
            <TooltipContent>New document</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open a file" onClick={props.onOpenFiles}>
                <FolderOpen />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Open .md or .txt files</TooltipContent>
          </Tooltip>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {searching ? (
            hits.length > 0 ? (
              <ul className="space-y-1" aria-label="Search results">
                {hits.map((hit) => row(hit.doc, hit))}
              </ul>
            ) : (
              <p translate="no" className="break-words px-2 py-6 text-center text-sm text-muted-foreground">{t("No document contains “{query}”.", { query: query.trim() })}</p>
            )
          ) : (
            <ul className="space-y-1" aria-label="Documents">
              {docs.map((doc) => row(doc))}
            </ul>
          )}
        </div>
        <div className="shrink-0 space-y-2 border-t px-3 py-2.5">
          <button type="button" onClick={props.onSample} className="flex items-center gap-1.5 rounded text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60">
            <Sparkles className="size-3.5" /> Open the sample document
          </button>
          {persistent ? (
            <p className="flex items-start gap-1.5 text-[11px] leading-snug text-muted-foreground">
              <HardDrive className="mt-px size-3.5 shrink-0" /> Saved in this browser only. Export anything you want to keep elsewhere.
            </p>
          ) : (
            <p className="flex items-start gap-1.5 text-[11px] leading-snug text-destructive">
              <TriangleAlert className="mt-px size-3.5 shrink-0" /> This browser is blocking storage, so documents will be lost when the tab closes. Export your work.
            </p>
          )}
        </div>
      </TabsContent>

      <TabsContent value="outline" className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {headings.length === 0 ? (
          <p translate="no" className="px-2 py-6 text-center text-sm text-muted-foreground">
            {t("Headings appear here. Start a line with")}{lang === "ja" || lang === "zh" ? "" : " "}
            <code className="rounded bg-muted px-1 font-mono text-xs">#</code>
            {lang === "ja" || lang === "zh" ? "" : " "}{t("to add one.")}
          </p>
        ) : (
          <ul aria-label="Document outline">
            {headings.map((heading, index) => (
              <li key={`${heading.slug}-${index}`}>
                <button
                  type="button"
                  onClick={() => props.onHeading(heading)}
                  style={{ paddingInlineStart: `${8 + (heading.level - minLevel) * 14}px` }}
                  className={cn(
                    "block w-full truncate rounded-md py-1 pe-2 text-start text-[13px] text-muted-foreground outline-none hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60",
                    heading.level === minLevel && "font-medium text-foreground",
                  )}
                >
                  {heading.text ? <bdi translate="no">{heading.text}</bdi> : "(empty heading)"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  );
}
