"use client";

import { Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import { t } from "@/i18n";
import { homeText } from "@/lib/home-text";
import { formatCount } from "@/lib/markdown/stats";
import { settingsStore } from "@/lib/settings";
import { getDocStore } from "@/lib/storage/doc-store";
import { getHistory } from "@/lib/storage/history";
import { useLocale } from "@/use-locale";

type State = "waiting" | "none" | "clearing" | "cleared" | "failed";

const said: Record<State, string> = {
  waiting: "",
  none: "Nothing is saved in this browser.",
  clearing: "Clearing…",
  cleared: "All saved work is gone from this browser.",
  failed: "The browser refused to clear it. Clear the site data in its settings instead.",
};

/** Removes everything the editor has kept on this device, after asking. */
export function ClearWork() {
  useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<State>("waiting");
  const [count, setCount] = useState(0);

  const ask = async () => {
    const documents = await getDocStore()
      .count()
      .then(
        (inside) => inside + (homeText.get() === null ? 0 : 1),
        () => null,
      );
    if (documents === null) {
      setState("failed");
      return;
    }
    setCount(documents);
    setState(documents === 0 ? "none" : "waiting");
    if (documents > 0) dialog.current?.showModal();
  };
  const clear = async () => {
    dialog.current?.close();
    setState("clearing");
    try {
      await getDocStore().clear(async () => {
        await getHistory().clear();
        settingsStore.forget();
        homeText.set(null);
        for (const key of Object.keys(localStorage)) if (key.startsWith("markdownpad:")) localStorage.removeItem(key);
      });
      setState("cleared");
    } catch {
      setState("failed");
    }
  };
  const keep = () => dialog.current?.close();

  return (
    <div className="clear-work">
      <button type="button" className="btn danger" disabled={state === "clearing"} onClick={() => void ask()}>
        <Trash2 size={18} aria-hidden="true" />
        {t("Clear saved work")}
      </button>
      <p role="status" data-failed={state === "failed" || undefined}>
        {t(said[state])}
      </p>
      <dialog ref={dialog} className="dialog" aria-labelledby="clear-title" onClick={(event) => event.target === event.currentTarget && keep()}>
        <header className="dialog-head">
          <h2 id="clear-title">{t("Clear all saved work?")}</h2>
          <button type="button" className="icon" aria-label={t("Close")} onClick={keep}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="dialog-body">
          <p translate="no">{formatCount(count, "{count} document, its earlier versions and its pictures are removed from this browser for good.", "{count} documents, their earlier versions and their pictures are removed from this browser for good.")}</p>
          <p className="clear-note">{t("There is no copy anywhere else. Export what you want to keep first. Your language and theme stay as they are.")}</p>
          <div className="dialog-foot">
            <button type="button" className="btn quiet" onClick={keep}>
              {t("Keep everything")}
            </button>
            <button type="button" className="btn danger" onClick={() => void clear()}>
              {t("Clear saved work")}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
