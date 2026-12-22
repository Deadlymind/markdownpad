"use client";

import { useLayoutEffect, useRef } from "react";
import { t } from "@/i18n";
import type { Offer } from "@/lib/editor/suggestions";
import { useLocale } from "@/use-locale";
import { desk, useCell } from "./desk";

const GAP = 6;

/** The blocks on offer, right below the slash. The text box keeps the focus and steers. */
export function SuggestionList() {
  useLocale();
  const offer = useCell(desk.suggestions.offer);
  return offer ? <List offer={offer} /> : null;
}

function List({ offer: { slash, blocks, at } }: { offer: Offer }) {
  const list = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const sheet = list.current;
    if (!sheet) return;
    if (!sheet.matches(":popover-open")) sheet.showPopover();
    const place = () => {
      const box = desk.writer.boxOf(slash.from);
      if (!box) return;
      const { offsetWidth: width, offsetHeight: height } = sheet;
      const room = window.visualViewport?.height ?? window.innerHeight;
      const below = box.bottom + GAP + height <= room || box.top - GAP - height < 0;
      sheet.style.top = `${below ? box.bottom + GAP : box.top - GAP - height}px`;
      const left = document.documentElement.dir === "rtl" ? box.right - width : box.left;
      sheet.style.left = `${Math.max(GAP, Math.min(left, window.innerWidth - width - GAP))}px`;
    };
    place();
    const frame = desk.writer.scroller();
    frame?.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      frame?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [slash, blocks]);

  useLayoutEffect(() => {
    list.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [at]);

  useLayoutEffect(() => {
    const away = (event: PointerEvent) => {
      if (event.target instanceof Node && !list.current?.contains(event.target)) desk.suggestions.close();
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, []);

  return (
    <div
      ref={list}
      id="suggestions"
      popover="manual"
      role="listbox"
      tabIndex={0}
      aria-label={t("Insert")}
      className="menu suggestions"
      // The text box must not lose the focus, or a phone puts its keyboard away.
      onMouseDown={(event) => event.preventDefault()}
    >
      {blocks.map((block, index) => (
        <div
          key={block.id}
          id={`suggestion-${index}`}
          role="option"
          aria-selected={index === at}
          className="menu-item"
          onPointerMove={() => desk.suggestions.point(index)}
          onClick={() => desk.suggestions.pick(index)}
        >
          <span className="block-sign" translate="no">
            {block.sign}
          </span>
          <span className="menu-words">{t(block.title)}</span>
        </div>
      ))}
    </div>
  );
}
