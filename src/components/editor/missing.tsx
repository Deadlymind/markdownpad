"use client";

import { RotateCcw } from "lucide-react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

/** Stands where a part of the editor could not be fetched. What has been written is stored, so nothing is lost by loading again. */
export function Missing() {
  useLocale();
  return (
    <div className="missing" role="alert">
      <h2>{t("This part of the editor could not be loaded")}</h2>
      <p>{t("Your text is safe. Check your connection, then load the editor again.")}</p>
      <button type="button" className="btn" onClick={() => location.reload()}>
        <RotateCcw size={18} aria-hidden="true" />
        {t("Load again")}
      </button>
    </div>
  );
}

/** For parts that are fetched when they are first wanted. */
export const missing = () => ({ default: Missing });
