"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { type ButtonHTMLAttributes, createContext, type KeyboardEvent, type MouseEvent, type ReactNode, useContext, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { printed, useApple } from "@/kit";

type Props = {
  /** What stands on the button. */
  face: ReactNode;
  /** The name of the menu, and of its button when that shows only an icon. */
  label: string;
  className?: string;
  /** The edge of the button the menu lines up with. */
  align?: "start" | "end";
  /** Above the button by preference, for bars at the bottom of a phone. */
  above?: boolean;
  tip?: string;
  /** Anything but plain choices, such as a slider: then it is a panel, not a menu. */
  panel?: boolean;
  /** Leaves the focus in the text, so that a phone does not put its keyboard away. */
  calm?: boolean;
  menuClass?: string;
  children: ReactNode;
} & Pick<ButtonHTMLAttributes<HTMLButtonElement>, "disabled" | "id">;

const GAP = 6;
const ITEMS = ".menu-item:not([aria-disabled=true])";
/** What the choices need to know: in a panel they are plain buttons, in a menu they are menu items. */
const Around = createContext({ panel: false, calm: false });
const stayPut = (event: MouseEvent) => event.preventDefault();

/** A button with a sheet of choices. The browser closes it on Escape and on a click elsewhere. */
export function Menu({ face, label, className = "", align = "start", above = false, tip, panel = false, calm = false, menuClass = "", children, ...rest }: Props) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const place = () => {
    const box = button.current?.getBoundingClientRect();
    const menu = sheet.current;
    if (!box || !menu) return;
    menu.style.maxHeight = "";
    const { offsetWidth: width, offsetHeight: height } = menu;
    const down = window.innerHeight - box.bottom - GAP * 2;
    const up = box.top - GAP * 2;
    const goesUp = above ? up >= Math.min(height, down) : height > down && up > down;
    const room = goesUp ? up : down;
    menu.style.maxHeight = `${Math.max(120, room)}px`;
    menu.style.top = `${goesUp ? box.top - GAP - Math.min(height, room) : box.bottom + GAP}px`;
    const rtl = document.documentElement.dir === "rtl";
    const left = (align === "start") !== rtl ? box.left : box.right - width;
    menu.style.left = `${Math.max(GAP, Math.min(left, window.innerWidth - width - GAP))}px`;
  };

  const steer = (event: KeyboardEvent<HTMLDivElement>) => {
    if (panel && !(event.target as Element).matches(".menu-item")) return;
    const items = [...(sheet.current?.querySelectorAll<HTMLElement>(ITEMS) ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const to = event.key === "ArrowDown" ? (at + 1) % items.length : event.key === "ArrowUp" ? (at - 1 + items.length) % items.length : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : -1;
    if (to >= 0) {
      event.preventDefault();
      items[to]?.focus();
    } else if (event.key === "Tab" && !panel) sheet.current?.hidePopover();
    else if (event.key.length === 1 && /\S/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const letter = event.key.toLocaleLowerCase();
      const found = [...items.slice(at + 1), ...items.slice(0, at + 1)].find((item) => item.textContent?.trim().toLocaleLowerCase().startsWith(letter));
      found?.focus();
    }
  };

  return (
    <>
      <button ref={button} type="button" className={className} onMouseDown={calm ? stayPut : undefined} popoverTarget={id} aria-haspopup={panel ? "dialog" : "menu"} aria-expanded={open} aria-label={tip ? label : undefined} data-tip={tip} {...rest}>
        {face}
      </button>
      <div
        ref={sheet}
        id={id}
        popover="auto"
        role={panel ? "dialog" : "menu"}
        aria-label={label}
        className={`menu ${menuClass}`}
        onBeforeToggle={(event) => {
          // The choices exist only while they are on screen, and have to be there before it is measured.
          const opens = event.newState === "open";
          flushSync(() => setOpen(opens));
        }}
        onToggle={(event) => {
          if (event.newState !== "open") return;
          place();
          if (calm && document.activeElement instanceof HTMLTextAreaElement) return;
          const first = sheet.current?.querySelector<HTMLElement>(".menu-item[aria-checked=true], [data-first]") ?? sheet.current?.querySelector<HTMLElement>(".menu-item, button, input, select, a");
          first?.focus();
        }}
        onKeyDown={steer}
      >
        {open ? <Around value={{ panel, calm }}>{children}</Around> : null}
      </div>
    </>
  );
}

type ItemProps = {
  icon?: ReactNode;
  /** A second line that says more. */
  note?: ReactNode;
  /** The shortcut, as the commands name it: "mod+p". */
  keys?: string;
  /** Present on choices that are on or off. */
  checked?: boolean;
  /** One of several, of which only one can be on. */
  radio?: boolean;
  /** Why it cannot be used now. Shown instead of the note. */
  blocked?: string;
  tone?: "bad";
  /** Leaves the menu open, for things that are switched rather than done. */
  stay?: boolean;
  onPick: () => void;
  children: ReactNode;
  user?: boolean;
};

export function MenuItem({ icon, note, keys, checked, radio = false, blocked, tone, stay = false, onPick, children, user = false }: ItemProps) {
  const { panel, calm } = useContext(Around);
  const apple = useApple();
  return (
    <button
      type="button"
      role={panel ? undefined : checked === undefined ? "menuitem" : radio ? "menuitemradio" : "menuitemcheckbox"}
      aria-checked={panel ? undefined : checked}
      aria-pressed={panel ? checked : undefined}
      aria-disabled={blocked ? true : undefined}
      className="menu-item"
      data-tone={tone}
      tabIndex={panel ? undefined : -1}
      onMouseDown={calm ? stayPut : undefined}
      onClick={(event) => {
        if (blocked) return;
        // Closed first, so that whatever happens next can take the focus.
        if (!stay) event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
        onPick();
      }}
    >
      {checked === undefined ? icon : <span className="menu-check">{checked ? <Check size={18} aria-hidden="true" /> : null}</span>}
      <span className="menu-words">
        <span data-user-content={user ? "" : undefined}>{children}</span>
        {blocked || note ? <small>{blocked ?? note}</small> : null}
      </span>
      {keys ? <kbd>{printed(keys, apple).join(" ")}</kbd> : null}
    </button>
  );
}

export function MenuLink({ href, icon, current, children }: { href: string; icon?: ReactNode; current?: boolean; children: ReactNode }) {
  const { panel } = useContext(Around);
  return (
    <Link href={href} role={panel ? undefined : "menuitem"} className="menu-item" tabIndex={panel ? undefined : -1} aria-current={current ? "page" : undefined} onClick={(event) => event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover()}>
      {icon}
      <span className="menu-words">{children}</span>
    </Link>
  );
}

export const MenuLine = () => <hr className="menu-line" />;
export const MenuTitle = ({ children }: { children: ReactNode }) => <p className="menu-title">{children}</p>;
