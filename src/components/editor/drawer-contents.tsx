"use client";

import { X } from "lucide-react";
import type { KeyboardEvent } from "react";
import { t } from "@/i18n";
import { settingsStore, type SidebarTab } from "@/lib/settings";
import { useSettings } from "./desk";
import { Documents } from "./documents";
import { Outline } from "./outline";
import { Versions } from "./versions";

const tabs: readonly { id: SidebarTab; name: string }[] = [
  { id: "documents", name: "Documents" },
  { id: "outline", name: "Outline" },
  { id: "versions", name: "Versions" },
];

/** What the drawer holds, wherever it stands. */
export function Contents({ onClose }: { onClose?: () => void }) {
  const { sidebarTab: tab } = useSettings();
  const show = (next: SidebarTab) => settingsStore.update({ sidebarTab: next });
  const steer = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = tabs.findIndex(({ id }) => id === tab);
    const forward = document.documentElement.dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const back = document.documentElement.dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    const to = event.key === forward ? at + 1 : event.key === back ? at - 1 : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
    if (to === null) return;
    event.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length];
    show(next.id);
    event.currentTarget.querySelector<HTMLElement>(`[data-tab=${next.id}]`)?.focus();
  };
  return (
    <div className="drawer-body">
      <div className="drawer-head">
        <div className="tabs" role="tablist" aria-label={t("Documents, outline and versions")} onKeyDown={steer}>
          {tabs.map(({ id, name }) => (
            <button key={id} type="button" role="tab" id={`tab-${id}`} data-tab={id} aria-selected={tab === id} aria-controls="drawer-panel" tabIndex={tab === id ? 0 : -1} onClick={() => show(id)}>
              {t(name)}
            </button>
          ))}
        </div>
        {onClose ? (
          <button type="button" className="icon" aria-label={t("Close")} onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <div className="drawer-panel" id="drawer-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "documents" ? <Documents /> : tab === "outline" ? <Outline /> : <Versions />}
      </div>
    </div>
  );
}
