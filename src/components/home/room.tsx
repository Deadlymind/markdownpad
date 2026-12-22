"use client";

import { createContext, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useContext, useMemo, useRef, useState } from "react";

/** The line between what is typed and what is printed. It is the same one all the way down the page. */
export type Line = {
  /** Its distance from the side where reading starts, in per cent of the room. */
  at: () => number;
  move: (to: number, ease?: boolean) => void;
  rtl: () => boolean;
  /** The typed side stands, so the line can come in. */
  ready: () => void;
};

const LineContext = createContext<Line | null>(null);

export function useLine(): Line {
  const line = useContext(LineContext);
  if (!line) throw new Error("This belongs inside a Room");
  return line;
}

type Pull = { id: number; x: number; y: number; from: number; pulling: boolean };

export function Room({ label, left, right, children }: { label: string; left: string; right: string; children: ReactNode }) {
  const room = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [pace, setPace] = useState<"" | "sweep" | "ease">("");
  const now = useRef(0);
  const begun = useRef(false);
  const pull = useRef<Pull | null>(null);

  const line = useMemo<Line>(() => {
    const move = (to: number, ease = false) => {
      now.current = Math.min(100, Math.max(0, to));
      setPace(ease ? "ease" : "");
      setAt(now.current);
    };
    return {
      at: () => now.current,
      move: (to, ease) => {
        begun.current = true;
        move(to, ease);
      },
      rtl: () => document.documentElement.dir === "rtl",
      ready: () => {
        if (begun.current) return;
        begun.current = true;
        now.current = 50;
        setPace("sweep");
        setAt(50);
      },
    };
  }, []);

  /** A distance on the screen as a distance along the reading direction, in per cent. */
  const along = (pixels: number) => ((line.rtl() ? -pixels : pixels) / (room.current?.offsetWidth ?? 1)) * 100;

  // The line itself follows the pointer at once.
  const grab = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus({ preventScroll: true });
    pull.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: line.at(), pulling: true };
  };
  // On a touch screen a sideways swipe anywhere takes the line along; up and down still scrolls.
  const touch = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" || pull.current) return;
    pull.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: line.at(), pulling: false };
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const held = pull.current;
    if (!held || held.id !== event.pointerId) return;
    const x = event.clientX - held.x;
    if (!held.pulling) {
      if (Math.abs(x) < 9 || Math.abs(x) < Math.abs(event.clientY - held.y)) return;
      held.pulling = true;
      held.x = event.clientX;
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    line.move(held.from + along(x));
  };
  const drop = (event: PointerEvent<HTMLElement>) => {
    if (pull.current?.id === event.pointerId) pull.current = null;
  };

  const press = (event: KeyboardEvent) => {
    const step = event.shiftKey ? 10 : 2;
    const forward = line.rtl() ? "ArrowLeft" : "ArrowRight";
    const back = line.rtl() ? "ArrowRight" : "ArrowLeft";
    const to =
      event.key === forward || event.key === "ArrowUp"
        ? line.at() + step
        : event.key === back || event.key === "ArrowDown"
          ? line.at() - step
          : event.key === "PageUp"
            ? line.at() + 10
            : event.key === "PageDown"
              ? line.at() - 10
              : event.key === "Home"
                ? 0
                : event.key === "End"
                  ? 100
                  : null;
    if (to === null) return;
    event.preventDefault();
    line.move(to, true);
  };

  return (
    <LineContext value={line}>
      <div
        ref={room}
        className="room"
        data-pace={pace || undefined}
        style={{ "--x": `${at}%` } as CSSProperties}
        onPointerDown={touch}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={drop}
      >
        {children}
        <div className="cut" onPointerDown={grab} aria-hidden="true" />
        <div className="grip" role="slider" tabIndex={0} aria-label={label} aria-orientation="horizontal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at)} onPointerDown={grab} onKeyDown={press}>
          <span className="grip-side" aria-hidden="true">
            {left}
          </span>
          <svg className="grip-mark" viewBox="0 0 28 20" width="28" height="20" aria-hidden="true">
            <path d="M9 4 3 10l6 6M19 4l6 6-6 6" />
          </svg>
          <span className="grip-side" aria-hidden="true">
            {right}
          </span>
        </div>
      </div>
    </LineContext>
  );
}
