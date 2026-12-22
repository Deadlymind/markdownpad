"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { desk, type Question, useCell } from "./desk";

/** Asks for one line: a name, a folder. */
export function Ask() {
  useLocale();
  const question = useCell(desk.question);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (question && !element?.open) element?.showModal();
    if (!question && element?.open) element.close();
  }, [question]);
  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby="ask-title"
      onClose={() => desk.question.set(null)}
      onClick={(event) => {
        if (event.target === event.currentTarget) desk.question.set(null);
      }}
    >
      {question ? <Form question={question} /> : null}
    </dialog>
  );
}

function Form({ question }: { question: Question }) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.select();
  }, []);
  const close = () => desk.question.set(null);
  const answer = (text: string) => {
    const said = text.trim();
    if (!said && !question.empty) {
      field.current?.focus();
      return;
    }
    close();
    question.answer(said);
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        answer(field.current?.value ?? "");
      }}
    >
      <header className="dialog-head">
        <h2 id="ask-title">{question.title}</h2>
        <button type="button" className="icon" aria-label={t("Close")} onClick={close}>
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      <div className="dialog-body">
        <label className="ask-field" htmlFor={id}>
          {question.label}
          <input ref={field} id={id} type="text" defaultValue={question.value} maxLength={120} autoComplete="off" aria-describedby={question.note ? `${id}-note` : undefined} data-user-content="" autoFocus />
        </label>
        {question.known?.length ? (
          <ul className="ask-known">
            {question.known.map((one) => (
              <li key={one}>
                <button type="button" className="btn" data-user-content="" aria-pressed={one === question.value} onClick={() => answer(one)}>
                  {one}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {question.note ? (
          <p className="ask-note" id={`${id}-note`}>
            {question.note}
          </p>
        ) : null}
        <div className="dialog-foot">
          <button type="button" className="btn quiet" onClick={close}>
            {t("Cancel")}
          </button>
          <button type="submit" className="btn primary">
            {question.action}
          </button>
        </div>
      </div>
    </form>
  );
}
