"use client";

import { memo, useLayoutEffect, useRef } from "react";
import type { FinishedSlide } from "@/lib/markdown/export";
import { fitStage } from "@/lib/markdown/stage";
import type { PreviewTheme } from "@/lib/settings";

type Props = Pick<FinishedSlide, "html" | "cover"> & {
  theme: PreviewTheme;
  dir: "ltr" | "rtl";
  /** A small picture of a slide, which is not read and not clicked. */
  still?: boolean;
};

/** One slide at its full size of 1280 by 720. Whoever shows it says how much smaller it stands there. */
export const Stage = memo(function Stage({ html, cover, theme, dir, still = false }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const fit = () => fitStage(element);
    fit();
    // Letters and pictures that arrive later need another room.
    let current = true;
    void document.fonts.ready.then(() => {
      if (current) fit();
    });
    const pictures = [...element.querySelectorAll("img")].filter((picture) => !picture.complete);
    for (const picture of pictures) picture.addEventListener("load", fit, { once: true });
    return () => {
      current = false;
      for (const picture of pictures) picture.removeEventListener("load", fit);
    };
  }, [html, theme, cover]);
  return (
    <div ref={stage} className="md-stage" data-preview="" translate="no" inert={still} aria-hidden={still || undefined}>
      {/* Made by the same function as the exported slides, which cleans it. */}
      <div dir={dir} className={`md-body md-light md-theme-${theme}${cover ? " md-cover" : ""}`} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
});
