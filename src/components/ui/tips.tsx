"use client";

import { useEffect, useRef } from "react";

const WAIT = 450;

/** Names the buttons that show only an icon. One tip for the whole page; it reads `data-tip`. */
export function Tips() {
  const tip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sheet = tip.current;
    if (!sheet || !("popover" in sheet)) return;
    let timer = 0;
    let owner: HTMLElement | null = null;
    let shownAt = 0;

    const hide = () => {
      window.clearTimeout(timer);
      owner = null;
      if (sheet.matches(":popover-open")) {
        sheet.hidePopover();
        shownAt = performance.now();
      }
    };
    const show = (button: HTMLElement) => {
      const text = button.dataset.tip;
      if (!text || !button.isConnected) return;
      const [name, keys] = text.split("\t");
      sheet.replaceChildren(name);
      if (keys) {
        const hint = document.createElement("kbd");
        hint.textContent = keys;
        sheet.append(hint);
      }
      if (!sheet.matches(":popover-open")) sheet.showPopover();
      const box = button.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = sheet;
      const below = box.bottom + 8 + height < window.innerHeight;
      sheet.style.top = `${below ? box.bottom + 8 : box.top - 8 - height}px`;
      sheet.style.left = `${Math.max(6, Math.min(box.left + box.width / 2 - width / 2, window.innerWidth - width - 6))}px`;
    };
    const buttonOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>("[data-tip]") : null);

    const over = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const button = buttonOf(event.target);
      if (button === owner) return;
      hide();
      if (!button || button.getAttribute("aria-expanded") === "true") return;
      owner = button;
      // Going along a row of buttons, the next tip comes at once.
      timer = window.setTimeout(() => show(button), performance.now() - shownAt < 300 ? 0 : WAIT);
    };
    const focus = (event: FocusEvent) => {
      const button = buttonOf(event.target);
      if (!button?.matches(":focus-visible")) return;
      hide();
      owner = button;
      show(button);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerdown", hide);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", hide);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", hide, { passive: true, capture: true });
    return () => {
      hide();
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerdown", hide);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", hide, { capture: true });
    };
  }, []);
  // The button has its own name for screen readers.
  return <div ref={tip} popover="manual" className="tip" aria-hidden="true" data-user-content="" />;
}
