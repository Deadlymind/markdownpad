"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { type KeyboardEvent, type MouseEvent, useEffect, useRef, useState } from "react";
import { rtl, t } from "@/i18n";
import { insideLink } from "@/lib/editor/page";
import type { FinishedSlide } from "@/lib/markdown/export";
import { STAGE } from "@/lib/markdown/stage";
import type { PreviewTheme } from "@/lib/settings";
import { useLocale } from "@/use-locale";
import { desk, useCell } from "./desk";
import { Stage } from "./stage";

/** Without a movement of the hand, the controls leave the slide alone after this time. */
const IDLE = 2400;
/** A finger that moved this far was turning the page. */
const SWIPE = 40;

type Props = { slides: readonly FinishedSlide[]; theme: PreviewTheme; dir: "ltr" | "rtl" };

/** The slides over the whole screen, turned by keys, by tapping or by swiping. */
export function Show(props: Props) {
  const at = useCell(desk.showing);
  const dialog = useRef<HTMLDialogElement>(null);
  const open = at !== null;

  useEffect(() => {
    const sheet = dialog.current;
    if (!sheet || !open) return;
    const screen = sheet.firstElementChild;
    if (!sheet.open) sheet.showModal();
    if (screen instanceof HTMLElement) {
      screen.focus();
      // Where the browser does not allow it, the slides fill the window instead.
      void screen.requestFullscreen?.({ navigationUI: "hide" }).catch(() => undefined);
    }
    const left = () => {
      if (!document.fullscreenElement) desk.showing.set(null);
    };
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    void navigator.wakeLock?.request("screen").then(
      (held) => {
        if (gone) void held.release();
        else lock = held;
      },
      () => undefined,
    );
    document.addEventListener("fullscreenchange", left);
    return () => {
      gone = true;
      void lock?.release();
      document.removeEventListener("fullscreenchange", left);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      if (sheet.open) sheet.close();
    };
  }, [open]);

  return (
    <dialog ref={dialog} className="show" aria-label={t("Slides")} onClose={() => desk.showing.set(null)}>
      {at === null ? null : <Screen {...props} at={Math.max(0, Math.min(at, props.slides.length - 1))} />}
    </dialog>
  );
}

function Screen({ slides, theme, dir, at }: Props & { at: number }) {
  const language = useLocale();
  const screen = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const [still, setStill] = useState(false);
  const count = slides.length;
  const number = (value: number) => value.toLocaleString(language);

  // The slide before stays under the new one while the line draws it over.
  const [turn, setTurn] = useState<{ now: number; before: number | null }>({ now: at, before: null });
  if (turn.now !== at) setTurn({ now: at, before: turn.now });

  useEffect(() => {
    const element = screen.current;
    if (!element) return;
    const measured = new ResizeObserver(([{ contentRect }]) => element.style.setProperty("--scale", String(Math.min(contentRect.width / STAGE.width, contentRect.height / STAGE.height))));
    measured.observe(element);
    let timer = 0;
    const moved = () => {
      setStill(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setStill(true), IDLE);
    };
    moved();
    element.addEventListener("pointermove", moved);
    element.addEventListener("pointerdown", moved);
    return () => {
      measured.disconnect();
      window.clearTimeout(timer);
      element.removeEventListener("pointermove", moved);
      element.removeEventListener("pointerdown", moved);
    };
  }, []);

  const go = (to: number) => desk.showing.set(Math.max(0, Math.min(count - 1, to)));
  const press = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { key } = event;
    const onButton = event.target instanceof Element && event.target.closest("a, button");
    if (onButton && (key === " " || key === "Enter")) return;
    const forward = rtl() ? "ArrowLeft" : "ArrowRight";
    const back = rtl() ? "ArrowRight" : "ArrowLeft";
    if (key === " " ? !event.shiftKey : [forward, "ArrowDown", "PageDown", "Enter"].includes(key)) go(at + 1);
    else if (key === " " || [back, "ArrowUp", "PageUp", "Backspace"].includes(key)) go(at - 1);
    else if (key === "Home") go(0);
    else if (key === "End") go(count - 1);
    else return;
    event.preventDefault();
  };
  const click = (event: MouseEvent<HTMLDivElement>) => {
    const { target, clientX } = event;
    if (!(target instanceof Element)) return;
    const id = insideLink(target);
    if (id !== null) {
      event.preventDefault();
      const there = slides.findIndex(({ html }) => html.includes(`id="${id}"`));
      if (there !== -1) go(there);
      return;
    }
    if (target.closest("a, button, summary, input") || String(getSelection())) return;
    const moved = from.current === null ? 0 : clientX - from.current;
    // Only a tap near the side where reading starts leads back.
    const share = clientX / window.innerWidth;
    const forward = Math.abs(moved) > SWIPE ? (moved < 0) !== rtl() : (rtl() ? 1 - share : share) > 0.3;
    go(at + (forward ? 1 : -1));
  };

  const now = slides[turn.now];
  const before = turn.before === null ? undefined : slides[turn.before];
  return (
    <div
      ref={screen}
      className="show-screen"
      tabIndex={-1}
      data-still={still || undefined}
      data-back={turn.before !== null && turn.before > turn.now ? "" : undefined}
      onKeyDown={press}
      onPointerDown={(event) => {
        from.current = event.clientX;
      }}
      onClick={click}
    >
      {before ? (
        <div key={turn.before} className="show-part" data-part="before">
          <Stage html={before.html} cover={before.cover} theme={theme} dir={dir} still />
        </div>
      ) : null}
      {now ? (
        <div key={turn.now} className="show-part" data-part="now">
          <Stage html={now.html} cover={now.cover} theme={theme} dir={dir} />
        </div>
      ) : null}
      <p className="unseen" role="status">
        {t("Slide {number} of {count}", { number: number(at + 1), count: number(count) })}
      </p>
      <div className="show-line" aria-hidden="true" style={{ inlineSize: `${((at + 1) / count) * 100}%` }} />
      <div className="show-tools">
        <button type="button" className="icon" aria-label={t("Previous slide")} disabled={at === 0} onClick={() => go(at - 1)}>
          <ChevronLeft size={22} aria-hidden="true" className="turn" />
        </button>
        <span translate="no" aria-hidden="true">
          {number(at + 1)} / {number(count)}
        </span>
        <button type="button" className="icon" aria-label={t("Next slide")} disabled={at === count - 1} onClick={() => go(at + 1)}>
          <ChevronRight size={22} aria-hidden="true" className="turn" />
        </button>
        <button type="button" className="icon" aria-label={t("Leave the slides")} onClick={() => desk.showing.set(null)}>
          <X size={22} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
