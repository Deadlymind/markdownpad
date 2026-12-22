"use client";

import { useRef } from "react";
import { t } from "@/i18n";
import type { Doc } from "@/lib/storage/doc-store";
import { useLocale } from "@/use-locale";
import { desk } from "./desk";

/** The name of the document, typed like the heading it usually comes from. */
export function TitleField({ doc }: { doc: Doc }) {
  useLocale();
  // The title often follows the first line of the text. Whoever is writing in the field is left alone.
  return <Field key={`${doc.id} ${doc.title}`} doc={doc} />;
}

function Field({ doc }: { doc: Doc }) {
  const field = useRef<HTMLInputElement>(null);
  const keep = () => {
    const title = field.current?.value.trim() ?? "";
    if (title === doc.title) return;
    desk.store.rename(doc.id, title);
    if (field.current) field.current.value = desk.store.get(doc.id)?.title ?? title;
  };
  return (
    <label className="title-field">
      <span className="title-sign" aria-hidden="true" translate="no">
        #
      </span>
      <input
        ref={field}
        type="text"
        dir="auto"
        aria-label={t("Document title")}
        title={t("Left empty, the title follows the first heading.")}
        defaultValue={doc.title}
        maxLength={120}
        autoComplete="off"
        spellCheck={false}
        data-user-content=""
        onFocus={(event) => event.currentTarget.select()}
        onBlur={keep}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") event.currentTarget.value = doc.title;
          if (event.key !== "Enter" && event.key !== "Escape") return;
          event.preventDefault();
          event.currentTarget.blur();
          desk.writer.focus();
        }}
      />
    </label>
  );
}
