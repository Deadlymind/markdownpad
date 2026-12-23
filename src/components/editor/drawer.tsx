"use client";

import { lazy, Suspense, useEffect, useRef } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { closeDrawer, desk, useCell, useSettings, useTight } from "./desk";
import { missing } from "./missing";

/** On a first visit the drawer is closed, so what it holds comes a little later than the desk. */
const load = () => import("./drawer-contents");
const Contents = lazy(() => load().then((part) => ({ default: part.Contents }), missing));

/** Documents, outline and earlier versions. Beside the text where there is room, over it where there is not. */
export function Drawer() {
  useLocale();
  const { sidebarOpen, quiet } = useSettings();
  const tight = useTight();
  useEffect(() => {
    const soon = setTimeout(() => void load().catch(() => undefined), 2500);
    return () => clearTimeout(soon);
  }, []);
  if (tight) return <Sheet />;
  if (!sidebarOpen || quiet) return null;
  return (
    <aside className="drawer" id="drawer" aria-label={t("Documents, outline and versions")}>
      <Suspense fallback={null}>
        <Contents />
      </Suspense>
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
      <Suspense fallback={null}>{open ? <Contents onClose={closeDrawer} /> : null}</Suspense>
    </dialog>
  );
}
