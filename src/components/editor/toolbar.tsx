"use client";

import { useRef } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import {
  Bold,
  Code,
  FileCode2,
  Heading,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  ListTree,
  Minus,
  Search,
  Strikethrough,
  Table,
  TextQuote,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuShortcut, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export type ToolbarAction =
  | "bold"
  | "italic"
  | "strike"
  | "code"
  | "link"
  | "bullet"
  | "ordered"
  | "task"
  | "quote"
  | "codeblock"
  | "table"
  | "rule"
  | "toc"
  | "find"
  | `h${1 | 2 | 3 | 4 | 5 | 6}`;

type Props = {
  onAction(action: ToolbarAction): void;
  onImages(files: File[]): void;
};

function Tool({ label, shortcut, onClick, children }: { label: string; shortcut?: string; onClick(): void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-keyshortcuts={shortcut?.replace(/Ctrl/g, "Control")}
          // Keep the selection in the editor when a button is clicked with the mouse.
          onMouseDown={(event) => event.preventDefault()}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut && <kbd className="ms-2 font-mono text-[11px] opacity-70">{shortcut}</kbd>}
      </TooltipContent>
    </Tooltip>
  );
}

function Divider() {
  return <span className="mx-1 h-4 w-px shrink-0 bg-border" aria-hidden="true" />;
}

export function Toolbar({ onAction, onImages }: Props) {
  useLocale();
  const fileRef = useRef<HTMLInputElement>(null);
  const levels = [1, 2, 3, 4] as const;

  return (
    <div role="toolbar" aria-label="Formatting" className="flex h-10 shrink-0 items-center gap-0.5 overflow-x-auto border-b bg-background px-2 [scrollbar-width:none]">
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Heading">
                <Heading />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>Heading</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="start" className="w-48" onCloseAutoFocus={(event) => event.preventDefault()}>
          {levels.map((level) => (
            <DropdownMenuItem key={level} onSelect={() => onAction(`h${level}`)}>
              <span translate="no" className="font-heading font-semibold" style={{ fontSize: `${19 - level * 1.5}px` }}>
                {t(`Heading ${level}`)}
              </span>
              <DropdownMenuShortcut>Ctrl+Alt+{level}</DropdownMenuShortcut>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Tool label="Bold" shortcut="Ctrl+B" onClick={() => onAction("bold")}>
        <Bold />
      </Tool>
      <Tool label="Italic" shortcut="Ctrl+I" onClick={() => onAction("italic")}>
        <Italic />
      </Tool>
      <Tool label="Strikethrough" shortcut="Ctrl+Shift+X" onClick={() => onAction("strike")}>
        <Strikethrough />
      </Tool>
      <Tool label="Inline code" shortcut="Ctrl+E" onClick={() => onAction("code")}>
        <Code />
      </Tool>
      <Tool label="Link" shortcut="Ctrl+K" onClick={() => onAction("link")}>
        <Link2 />
      </Tool>
      <Tool label="Image" onClick={() => fileRef.current?.click()}>
        <ImageIcon />
      </Tool>
      <Divider />
      <Tool label="Bulleted list" shortcut="Ctrl+Shift+8" onClick={() => onAction("bullet")}>
        <List />
      </Tool>
      <Tool label="Numbered list" shortcut="Ctrl+Shift+7" onClick={() => onAction("ordered")}>
        <ListOrdered />
      </Tool>
      <Tool label="Task list" shortcut="Ctrl+Shift+9" onClick={() => onAction("task")}>
        <ListTodo />
      </Tool>
      <Tool label="Quote" shortcut="Ctrl+Shift+." onClick={() => onAction("quote")}>
        <TextQuote />
      </Tool>
      <Divider />
      <Tool label="Code block" onClick={() => onAction("codeblock")}>
        <FileCode2 />
      </Tool>
      <Tool label="Table" onClick={() => onAction("table")}>
        <Table />
      </Tool>
      <Tool label="Horizontal rule" onClick={() => onAction("rule")}>
        <Minus />
      </Tool>
      <Tool label="Insert or update table of contents" onClick={() => onAction("toc")}>
        <ListTree />
      </Tool>
      <Divider />
      <Tool label="Find and replace" shortcut="Ctrl+F" onClick={() => onAction("find")}>
        <Search />
      </Tool>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length > 0) onImages(files);
        }}
      />
    </div>
  );
}
