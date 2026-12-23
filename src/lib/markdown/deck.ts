import { escapeHtml } from "@/lib/html";
import type { PreviewTheme } from "@/lib/settings";
import { STEP, STEPS } from "./fit";
import { documentCss, slideCss } from "./styles";

/** The exported slides: one HTML file that shows itself, with nothing else to load. */

type Deck = {
  title: string;
  fonts: string;
  theme: PreviewTheme;
  language: string;
  direction: "ltr" | "rtl";
  slides: readonly { html: string; title: string; cover: boolean }[];
};

const deckCss = `
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; background: #fff; }
.md-stage { margin: 0 auto; border-bottom: 1px solid #c3d5dd; }
.line { display: none; }
.deck.on { position: fixed; inset: 0; overflow: hidden; }
.deck.on .md-stage { position: absolute; left: 50%; top: 50%; margin: -360px 0 0 -640px; border: 0; visibility: hidden; transform: scale(var(--scale, 1)); }
.deck.on .md-stage.now { visibility: visible; }
.deck.on + .line { display: block; position: fixed; inset-inline-start: 0; bottom: 0; height: 4px; width: 0; background: #00729c; transition: width 180ms; }
@media (prefers-reduced-motion: reduce) { .line { transition: none !important; } }
/* On a phone held upright the slide is a small sheet, so the room around it goes dark. */
@media screen and (orientation: portrait) { html, body { background: #0f1c22; } }
@page { size: 1280px 720px; margin: 0; }
@media print {
  .deck.on { position: static; overflow: visible; }
  .deck.on .md-stage, .md-stage { position: relative; left: 0; top: 0; margin: 0; border: 0; visibility: visible; transform: none; break-after: page; break-inside: avoid; }
  .deck.on .md-stage:last-child, .md-stage:last-child { break-after: auto; }
  .deck.on + .line { display: none; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;

/** Plain script, as it runs in a file on any computer. */
const deckScript = `
(() => {
  const deck = document.querySelector(".deck");
  const slides = [...deck.children];
  const line = document.querySelector(".line");
  const rtl = document.documentElement.dir === "rtl";
  let now = 0;
  const size = () => deck.style.setProperty("--scale", Math.min(innerWidth / 1280, innerHeight / 720));
  const fit = (stage) => {
    const body = stage.firstElementChild;
    const style = getComputedStyle(stage);
    const room = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    for (let step = 0; step < ${STEPS}; step++) {
      body.style.setProperty("--fit", 1 - step * ${STEP});
      if (body.offsetHeight <= room && body.scrollWidth <= body.clientWidth + 1) return;
    }
  };
  const show = (to) => {
    now = Math.max(0, Math.min(slides.length - 1, to));
    slides.forEach((slide, index) => {
      slide.classList.toggle("now", index === now);
      slide.inert = index !== now;
    });
    line.style.width = (slides.length > 1 ? (now / (slides.length - 1)) * 100 : 100) + "%";
    try {
      history.replaceState(null, "", "#" + (now + 1));
    } catch {}
  };
  addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    // A link that was reached with Tab keeps its own keys.
    if ((key === " " || key === "Enter") && event.target.closest("a, summary")) return;
    if (key === " " ? !event.shiftKey : ["PageDown", "ArrowDown", "Enter", rtl ? "ArrowLeft" : "ArrowRight"].includes(key)) show(now + 1);
    else if (key === " " || ["PageUp", "ArrowUp", "Backspace", rtl ? "ArrowRight" : "ArrowLeft"].includes(key)) show(now - 1);
    else if (key === "Home") show(0);
    else if (key === "End") show(slides.length - 1);
    else if (key === "f" || key === "F") {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.().catch(() => {});
    } else return;
    event.preventDefault();
  });
  let from = null;
  addEventListener("pointerdown", (event) => (from = event.clientX));
  addEventListener("click", (event) => {
    if (event.target.closest("a, summary, input") || String(getSelection())) return;
    const moved = from === null ? 0 : event.clientX - from;
    const share = event.clientX / innerWidth;
    const forward = Math.abs(moved) > 40 ? (moved < 0) !== rtl : (rtl ? 1 - share : share) > 0.3;
    show(now + (forward ? 1 : -1));
  });
  // "#3" is the third slide. Any other name is a place on one of them, such as a heading.
  const asked = () => {
    let name = location.hash.slice(1);
    if (/^\\d+$/.test(name)) return name - 1;
    try {
      name = decodeURIComponent(name);
    } catch {}
    const place = document.getElementById(name);
    const index = slides.findIndex((slide) => slide.contains(place));
    return place && index >= 0 ? index : now;
  };
  addEventListener("resize", size);
  addEventListener("hashchange", () => show(asked()));
  deck.classList.add("on");
  size();
  show(asked());
  document.fonts.ready.then(() => slides.forEach(fit));
})();
`;

export function deckHtml({ title, fonts, theme, language, direction, slides }: Deck): string {
  const stages = slides.map((slide) => `<section class="md-stage"${slide.title ? ` aria-label="${escapeHtml(slide.title)}"` : ""}><div class="md-body md-theme-${theme}${slide.cover ? " md-cover" : ""}">\n${slide.html}\n</div></section>`);
  return `<!DOCTYPE html>
<html lang="${escapeHtml(language)}" dir="${direction}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="MarkdownPad">
<title>${escapeHtml(title)}</title>
<style>${fonts}${documentCss}${slideCss}${deckCss}</style>
</head>
<body>
<main class="deck">
${stages.join("\n")}
</main>
<div class="line" aria-hidden="true"></div>
<script>${deckScript}</script>
</body>
</html>
`;
}
