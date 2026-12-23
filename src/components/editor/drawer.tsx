"use client";

import { X } from "lucide-react";
import { type KeyboardEvent, lazy, Suspense, useEffect, useRef } from "react";
import { t } from "@/i18n";
import { settingsStore, type SidebarTab } from "@/lib/settings";
import { useLocale } from "@/use-locale";
import { closeDrawer, desk, useCell, useSettings, useTight } from "./desk";
import { Documents } from "./documents";
import { missing } from "./missing";
import { Outline } from "./outline";

/** Fetched when it is looked at for the first time. */
const Versions = lazy(() => import("./versions").then((part) => ({ default: part.Versions }), missing));

const tabs: readonly { id: SidebarTab; name: string }[] = [
  { id: "documents", name: "Documents" },
  { id: "outline", name: "Outline" },
  { id: "versions", name: "Versions" },
];

/** Documents, outline and earlier versions. Beside the text where there is room, over it where there is not. */
export function Drawer() {
  useLocale();
  const { sidebarOpen, quiet } = useSettings();
  const tight = useTight();
  if (tight) return <Sheet />;
  if (!sidebarOpen || quiet) return null;
  return (
    <aside className="drawer" id="drawer" aria-label={t("Documents, outline and versions")}>
      <Contents />
    </aside>
  );
}

function Sheet() {
  const open = useCell(desk.drawer);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (open && !element?.open) element?.showModal();
    if (!open && element?.open) element.close();
  }, [open]);
  // Gone with the wider window, it must not come back by itself later.
  useEffect(() => closeDrawer, []);
  return (
    <dialog
      ref={dialog}
      className="drawer"
      id="drawer"
      aria-label={t("Documents, outline and versions")}
      onClose={closeDrawer}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeDrawer();
      }}
    >
      {open ? <Contents onClose={closeDrawer} /> : null}
    </dialog>
  );
}

function Contents({ onClose }: { onClose?: () => void }) {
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
        <Suspense fallback={null}>{tab === "documents" ? <Documents /> : tab === "outline" ? <Outline /> : <Versions />}</Suspense>
      </div>
    </div>
  );
}
