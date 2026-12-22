"use client";

import { type CSSProperties, useMemo } from "react";
import { t } from "@/i18n";
import { compare } from "@/lib/compare/diff";
import { useLocale } from "@/use-locale";
import { draftTexts } from "./documents";

/** Four drafts of one sentence. What the next one drops is struck out by the same comparison the editor uses. */
export function Drafts() {
  const language = useLocale();
  const drafts = useMemo(() => {
    void language;
    const texts = draftTexts();
    return texts.map((text, index) => {
      const next = texts[index + 1];
      return { text, parts: next === undefined ? [{ kind: "same" as const, text }] : compare(text, next).filter((part) => part.kind !== "in") };
    });
  }, [language]);
  return (
    <section className="drafts" aria-labelledby="drafts-title">
      <ol translate="no">
        {drafts.map(({ text, parts }, index) => (
          <li key={text} style={{ "--letters": text.length, "--draft": index } as CSSProperties}>
            {parts.map((part, at) => (part.kind === "out" ? <del key={at}>{part.text}</del> : <span key={at}>{part.text}</span>))}
          </li>
        ))}
      </ol>
      <div className="drafts-words">
        <h2 id="drafts-title">{t("Cut freely. Every draft is kept.")}</h2>
        <p>{t("MarkdownPad keeps earlier versions of each document on this device. It shows word by word what has changed since, and brings any of them back.")}</p>
      </div>
    </section>
  );
}
