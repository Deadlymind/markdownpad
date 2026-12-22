"use client";

import { type KeyboardEvent, type PointerEvent, useRef } from "react";
import { t } from "@/i18n";
import { settingsStore } from "@/lib/settings";
import { useLocale } from "@/use-locale";
import { setView, useSettings } from "./desk";

/** Let go nearer to an edge than this, in per cent, the line goes all the way. */
const EDGE = 12;
const LEAST = 20;
const HALF = 50;

const inside = (at: number) => Math.min(100 - LEAST, Math.max(LEAST, at));
const isRtl = () => document.documentElement.dir === "rtl";

/** The line between what is typed and what is printed, the same one as on the home page. At an edge, one side has the whole room. */
export function Divider() {
  useLocale();
  const { viewMode, splitRatio } = useSettings();
  const line = useRef<HTMLDivElement>(null);
  const pull = useRef<{ id: number; at: number; moved: boolean } | null>(null);
  const at = viewMode === "editor" ? 100 : viewMode === "preview" ? 0 : splitRatio * 100;

  /** While it is held, the line moves without asking React. */
  const show = (to: number) => line.current?.parentElement?.style.setProperty("--at", `${to}%`);
  const rest = (to: number) => {
    show(inside(to));
    settingsStore.update({ splitRatio: inside(to) / 100 });
  };

  const placeOf = (event: PointerEvent): number => {
    const box = line.current?.parentElement?.getBoundingClientRect();
    if (!box?.width) return at;
    const share = ((event.clientX - box.left) / box.width) * 100;
    return Math.min(100, Math.max(0, isRtl() ? 100 - share : share));
  };
  const grab = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus({ preventScroll: true });
    pull.current = { id: event.pointerId, at, moved: false };
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const held = pull.current;
    if (held?.id !== event.pointerId) return;
    const to = placeOf(event);
    if (!held.moved && Math.abs(to - held.at) < 0.4) return;
    held.moved = true;
    held.at = to;
    // Pulled in from an edge, it brings the other side along.
    if ((viewMode === "editor" || viewMode === "preview") && to > EDGE && to < 100 - EDGE) settingsStore.update({ viewMode: "split", splitRatio: inside(to) / 100 });
    show(to);
  };
  const drop = (event: PointerEvent<HTMLDivElement>) => {
    const held = pull.current;
    if (held?.id !== event.pointerId) return;
    pull.current = null;
    if (!held.moved) return;
    const { viewMode: now } = settingsStore.getSnapshot();
    if (now === "slides" || (held.at > EDGE && held.at < 100 - EDGE)) {
      rest(held.at);
      return;
    }
    const mode = held.at <= EDGE ? "preview" : "editor";
    show(mode === "editor" ? 100 : 0);
    if (now !== mode) setView(mode);
  };

  const press = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 2;
    const forward = isRtl() ? "ArrowLeft" : "ArrowRight";
    const back = isRtl() ? "ArrowRight" : "ArrowLeft";
    const to = event.key === forward ? at + step : event.key === back ? at - step : event.key === "Home" ? HALF : null;
    if (to === null) return;
    event.preventDefault();
    if (viewMode === "editor" || viewMode === "preview") settingsStore.update({ viewMode: "split" });
    rest(to);
  };

  return (
    <div
      ref={line}
      className="cutline"
      data-edge={at === 0 || at === 100 ? "" : undefined}
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={t("Resize editor and preview")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(at)}
      onPointerDown={grab}
      onPointerMove={move}
      onPointerUp={drop}
      onPointerCancel={drop}
      onDoubleClick={() => {
        if (viewMode === "editor" || viewMode === "preview") settingsStore.update({ viewMode: "split" });
        rest(HALF);
      }}
      onKeyDown={press}
    >
      <span className="cutline-grip">
        <svg viewBox="0 0 28 20" width="24" height="17" aria-hidden="true">
          <path d="M9 4 3 10l6 6M19 4l6 6-6 6" />
        </svg>
      </span>
    </div>
  );
}
