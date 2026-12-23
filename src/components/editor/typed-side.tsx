"use client";

import { type CSSProperties, useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import { t } from "@/i18n";
import { edited } from "@/kit";
import { listen } from "@/lib/editor/typing";
import { settingsStore } from "@/lib/settings";
import type { Doc } from "@/lib/storage/doc-store";
import { useLocale } from "@/use-locale";
import { embedPictures, fromHtml } from "./actions";
import { desk, useCell, useSettings } from "./desk";
import { FindBar } from "./find-bar";
import { Status } from "./status";
import { SuggestionList } from "./suggestion-list";
import { Toolbar } from "./toolbar";

/** The side where the document is typed: its tools, the text, and what there is to know about it. */
export function TypedSide({ doc }: { doc: Doc }) {
  const { focusParagraph, typewriter } = useSettings();
  const { open } = useCell(desk.finder.state);
  useEffect(() => desk.writer.setFocused(focusParagraph), [focusParagraph, doc.id]);
  useEffect(() => desk.writer.setTypewriter(typewriter), [typewriter, doc.id]);
  return (
    <section className="typed-side" data-focus={focusParagraph || undefined} data-typewriter={typewriter || undefined} aria-label={t("Editor")}>
      {open ? <FindBar /> : <Toolbar />}
      <Text key={doc.id} doc={doc} />
      <Status />
      <SuggestionList />
    </section>
  );
}

/** The text box, and the sheet that shows what is in it. Every document has its own, with its own steps to undo. */
function Text({ doc }: { doc: Doc }) {
  useLocale();
  const { editorFontSize, spellcheck } = useSettings();
  const frame = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const found = useRef<HTMLDivElement>(null);
  const offer = useCell(desk.suggestions.offer);

  const attach = useEffectEvent(() => {
    if (!frame.current || !area.current || !sheet.current || !found.current) return undefined;
    const { id, content } = doc;
    const { store, writer, suggestions, finder } = desk;
    writer.onText((text) => {
      store.setContent(id, text);
      // A message that offers to undo something else is out of date now.
      edited();
      suggestions.look();
      finder.refresh();
    });
    const detach = writer.attach({ frame: frame.current, area: area.current, sheet: sheet.current, found: found.current }, id, content);
    const offs = [
      listen(area.current, { writer, suggestions, converts: () => settingsStore.getSnapshot().convertPaste, convert: fromHtml, onPictures: (files) => void embedPictures(files) }),
      writer.caret.watch(() => suggestions.look()),
      // Another tab, another language, an undone deletion: the text can also change from outside.
      store.subscribe(() => {
        const now = store.get(id);
        if (now) writer.take(now.content);
      }),
      () => suggestions.close(),
      detach,
    ];
    finder.refresh();
    return () => {
      for (const off of offs) off();
    };
  });
  useLayoutEffect(() => attach(), []);

  return (
    <div className="typed-frame" ref={frame}>
      <div className="typed-sheet" style={{ "--size": `${editorFontSize}px` } as CSSProperties}>
        <div className="typed-found" ref={found} aria-hidden="true" />
        <div className="typed-text editor-mirror" ref={sheet} aria-hidden="true" translate="no" />
        <textarea
          ref={area}
          className="typed-text typed-area"
          translate="no"
          data-document=""
          aria-label={t("Markdown source")}
          aria-describedby="typing-hint"
          aria-autocomplete="list"
          aria-controls={offer ? "suggestions" : undefined}
          aria-activedescendant={offer ? `suggestion-${offer.at}` : undefined}
          placeholder={t("Start writing Markdown…")}
          spellCheck={spellcheck}
          autoCapitalize="sentences"
          autoComplete="off"
          autoCorrect={spellcheck ? "on" : "off"}
          rows={1}
          wrap="soft"
        />
        <span id="typing-hint" className="unseen">
          {t("Tab indents. Press Escape, then Tab, to move focus out of the editor.")}
        </span>
      </div>
    </div>
  );
}
