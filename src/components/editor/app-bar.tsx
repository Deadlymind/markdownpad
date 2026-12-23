"use client";

import { LanguageMenu } from "../../app/language";
import { useState } from "react";
import Link from "next/link";
import {
  ClipboardCopy,
  Code2,
  Columns2,
  Download,
  Eye,
  FileDown,
  FileText,
  Maximize2,
  PanelLeft,
  PencilLine,
  Printer,
  Settings2,
  Type,
} from "lucide-react";
import { LogoMark } from "@/components/site/logo";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { FONT_SIZES, PREVIEW_THEMES, type PreviewTheme, type Settings, type ViewMode } from "@/lib/settings";
import { cn } from "@/lib/utils";

export type ExportKind = "markdown" | "html" | "pdf" | "copy-html" | "copy-rich" | "copy-markdown";

type Props = {
  title: string;
  settings: Settings;
  sidebarOpen: boolean;
  onToggleSidebar(): void;
  onOpenMobileSidebar(): void;
  onRename(title: string): void;
  onViewMode(mode: ViewMode): void;
  onSettings(patch: Partial<Settings>): void;
  onExport(kind: ExportKind): void;
};

const VIEWS: { mode: ViewMode; label: string; shortcut: string; icon: typeof Eye }[] = [
  { mode: "editor", label: "Editor only", shortcut: "Alt+1", icon: PencilLine },
  { mode: "split", label: "Split view", shortcut: "Alt+2", icon: Columns2 },
  { mode: "preview", label: "Preview only", shortcut: "Alt+3", icon: Eye },
  { mode: "focus", label: "Distraction-free", shortcut: "Alt+4", icon: Maximize2 },
];

function TitleField({ title, onRename }: { title: string; onRename(title: string): void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      value={draft ?? title}
      aria-label="Document title"
      title="Rename this document"
      spellCheck={false}
      className="h-8 w-full min-w-0 max-w-md truncate rounded-md border border-transparent bg-transparent px-2 text-sm font-medium outline-none hover:border-border focus-visible:border-ring focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-ring/40"
      onFocus={(event) => {
        setDraft(title);
        event.currentTarget.select();
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (draft !== null && draft.trim() !== title) onRename(draft);
        setDraft(null);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        else if (event.key === "Escape") {
          setDraft(null);
          // Blur after the draft is cleared so the cancelled text is not saved.
          const input = event.currentTarget;
          requestAnimationFrame(() => input.blur());
        }
      }}
    />
  );
}

export function AppBar({ title, settings, sidebarOpen, onToggleSidebar, onOpenMobileSidebar, onRename, onViewMode, onSettings, onExport }: Props) {
  const keepOpen = (event: Event) => event.preventDefault();

  return (
    <header className="flex h-12 shrink-0 items-center gap-1.5 border-b bg-background px-2 max-[450px]:h-auto max-[450px]:flex-wrap max-[450px]:justify-between max-[450px]:gap-0.5 max-[450px]:px-1 max-[450px]:py-1 has-[.ld-design]:max-lg:gap-0.5 has-[.ld-design]:max-lg:px-1 max-[350px]:[&_.ld-design]:hidden!">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" className="hidden md:inline-flex" aria-label={sidebarOpen ? "Hide sidebar" : "Show sidebar"} aria-pressed={sidebarOpen} onClick={onToggleSidebar}>
            <PanelLeft className="rtl:-scale-x-100" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{sidebarOpen ? "Hide sidebar" : "Show sidebar"}</TooltipContent>
      </Tooltip>
      <Button variant="ghost" size="icon" className="md:hidden" aria-label="Documents and outline" onClick={onOpenMobileSidebar}>
        <PanelLeft className="rtl:-scale-x-100" />
      </Button>
      <Link href="/" aria-label="MarkdownPad home" className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
        <LogoMark className="size-7" />
      </Link>
      <div className="min-w-0 flex-1 max-[450px]:order-last max-[450px]:basis-full">
        <TitleField title={title} onRename={onRename} />
      </div>

      <div role="radiogroup" aria-label="View" className="flex shrink-0 items-center rounded-lg bg-muted p-0.5">
        {VIEWS.map(({ mode, label, shortcut, icon: Icon }) => {
          const selected = settings.viewMode === mode;
          return (
            <Tooltip key={mode}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={label}
                  onClick={() => onViewMode(mode)}
                  className={cn(
                    "flex h-7 w-8 max-[450px]:w-7 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 [&_svg]:size-4",
                    selected && "bg-background text-foreground shadow-xs",
                    mode === "split" && "max-sm:hidden",
                  )}
                >
                  <Icon />
                </button>
              </TooltipTrigger>
              <TooltipContent>
                {label}
                <kbd className="ms-2 font-mono text-[11px] opacity-70">{shortcut}</kbd>
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button className="bg-brand text-brand-foreground hover:bg-brand/85 max-sm:size-8 max-sm:p-0" aria-label="Export">
            <Download /> <span className="max-sm:hidden">Export</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel>Download</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => onExport("markdown")}>
            <FileDown /> Markdown file (.md)
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onExport("html")}>
            <Code2 /> Standalone HTML (.html)
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onExport("pdf")}>
            <Printer /> PDF or print…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Copy</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => onExport("copy-rich")}>
            <ClipboardCopy /> Rich text, for email and docs
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onExport("copy-html")}>
            <Code2 /> HTML source
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onExport("copy-markdown")}>
            <FileText /> Markdown source
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Settings">
                <Settings2 />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>Settings</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>Preview theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={settings.previewTheme} onValueChange={(value) => onSettings({ previewTheme: value as PreviewTheme })}>
            {PREVIEW_THEMES.map((theme) => (
              <DropdownMenuRadioItem key={theme.value} value={theme.value} onSelect={keepOpen}>
                <span className="flex flex-col">
                  <span>{theme.label}</span>
                  <span className="text-xs text-muted-foreground">{theme.hint}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem checked={settings.syncScroll} onCheckedChange={(value) => onSettings({ syncScroll: value })} onSelect={keepOpen}>
            Synchronised scrolling
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={settings.math} onCheckedChange={(value) => onSettings({ math: value })} onSelect={keepOpen}>
            Maths with $…$ (KaTeX)
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={settings.mermaid} onCheckedChange={(value) => onSettings({ mermaid: value })} onSelect={keepOpen}>
            Mermaid diagrams
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={settings.convertPaste} onCheckedChange={(value) => onSettings({ convertPaste: value })} onSelect={keepOpen}>
            Convert pasted rich text to Markdown
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={settings.spellcheck} onCheckedChange={(value) => onSettings({ spellcheck: value })} onSelect={keepOpen}>
            Spell check in the editor
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Type /> Editor font size
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup value={String(settings.editorFontSize)} onValueChange={(value) => onSettings({ editorFontSize: Number(value) })}>
                {FONT_SIZES.map((size) => (
                  <DropdownMenuRadioItem key={size} value={String(size)} onSelect={keepOpen}>
                    {size} px
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
      <LanguageMenu />
      <ThemeToggle />
    </header>
  );
}
