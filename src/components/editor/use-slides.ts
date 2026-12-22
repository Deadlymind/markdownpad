import { useEffect, useState } from "react";
import type { FinishedSlide } from "@/lib/markdown/export";
import { slidesHere } from "@/lib/markdown/stage";
import type { Doc } from "@/lib/storage/doc-store";
import { useLocale } from "@/use-locale";
import { desk, useSettings } from "./desk";

/** Typing is given this moment before the slides are made again. */
const PAUSE = 220;

type Made = { key: string; text: string; slides: readonly FinishedSlide[] };

/** The document cut into slides, or null while the first ones are being made. */
export function useSlides({ id, content }: Doc): readonly FinishedSlide[] | null {
  const language = useLocale();
  const { previewTheme: theme, math, mermaid } = useSettings();
  const [made, setMade] = useState<Made | null>(null);
  const key = [id, theme, math, mermaid, language].join("|");

  useEffect(() => {
    if (made?.key === key && made.text === content) return;
    let current = true;
    const timer = setTimeout(
      () => {
        slidesHere(content, { theme, math, mermaid, images: desk.store.images }).then(
          (slides) => {
            if (current) setMade({ key, text: content, slides });
          },
          () => undefined,
        );
      },
      made?.key === key ? PAUSE : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [made, key, content, theme, math, mermaid]);

  return made?.key.startsWith(`${id}|`) ? made.slides : null;
}
