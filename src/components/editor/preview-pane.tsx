"use client";

import "katex/dist/katex.min.css";
import { useEffect, useRef, type MouseEvent, type RefObject } from "react";
import { useLocale } from "@/use-locale";
import { rtl } from "@/i18n";
import { useTheme } from "next-themes";
import { enhance } from "@/lib/markdown/enhance";
import { sanitizeHtml } from "@/lib/markdown/sanitize";
import type { PreviewTheme } from "@/lib/settings";
import type { ImageStore } from "@/lib/storage/images";
import { cn } from "@/lib/utils";

type Props = {
  /** Rendered Markdown, not yet sanitised. */
  html: string;
  theme: PreviewTheme;
  images: ImageStore;
  scrollRef: RefObject<HTMLDivElement | null>;
  className?: string;
  /** Called whenever the height of the content may have changed. */
  onLayout(): void;
  onScroll(): void;
  onToggleTask(line: number): void;
  onJumpToLine(line: number): void;
};

export function PreviewPane({ html, theme, images, scrollRef, className, onLayout, onScroll, onToggleTask, onJumpToLine }: Props) {
  const lang = useLocale();
  const contentRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef(onLayout);
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";

  useEffect(() => {
    layoutRef.current = onLayout;
  }, [onLayout]);

  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    // The only place where document HTML reaches the page, and it is sanitised first.
    content.innerHTML = sanitizeHtml(html);
    let current = true;
    void enhance(content, { images, imageMode: "object", mathOutput: "htmlAndMathml", mermaidTheme: dark ? "dark" : "default", interactive: true }).then(() => {
      if (current) layoutRef.current();
    });
    layoutRef.current();
    return () => {
      current = false;
    };
  }, [html, images, dark, lang]);

  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const observer = new ResizeObserver(() => layoutRef.current());
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  const lineOf = (target: EventTarget): number | null => {
    const el = target instanceof Element ? target.closest<HTMLElement>("[data-line]") : null;
    const line = el ? Number(el.dataset.line) : NaN;
    return Number.isFinite(line) ? line : null;
  };

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target instanceof HTMLInputElement && target.classList.contains("task-list-item-checkbox")) {
      const line = lineOf(target);
      if (line !== null) onToggleTask(line);
      else event.preventDefault();
      return;
    }
    const link = target.closest("a");
    const href = link?.getAttribute("href");
    if (href?.startsWith("#")) {
      // Footnotes and heading links scroll inside the preview instead of changing the page URL.
      event.preventDefault();
      let id = href.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch {
        // Keep the raw fragment.
      }
      const destination = id ? contentRef.current?.querySelector(`[id="${CSS.escape(id)}"]`) : null;
      destination?.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  };

  return (
    <div
      ref={scrollRef}
      className={cn("h-full overflow-y-auto overscroll-contain bg-card", className)}
      onScroll={onScroll}
      tabIndex={0}
      role="region"
      aria-label="Preview"
    >
      <div
        ref={contentRef}
        translate="no"
        dir={rtl() ? "rtl" : "ltr"}
        lang={lang}
        className={cn("md-body mx-auto max-w-[860px] px-6 pt-6 pb-[40vh] sm:px-8", `md-theme-${theme}`)}
        onClick={handleClick}
        onDoubleClick={(event) => {
          if (event.target instanceof HTMLInputElement || (event.target instanceof Element && event.target.closest("a"))) return;
          const line = lineOf(event.target);
          if (line !== null) onJumpToLine(line);
        }}
      />
    </div>
  );
}
