/**
 * The stylesheet for rendered documents. It is kept as a string because it is used in three
 * places: the app shows documents with it, and exported pages and slides carry it inside them, so
 * that they look the same without any other file.
 */

const SANS = `-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"`;
const BOOK = `var(--font-literata, "Literata"), "Loadout Script", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`;
const GROTESK = `var(--font-hanken, "Hanken Grotesk"), "Loadout Script", ${SANS}`;
const TYPED = `var(--font-courier, "Courier Prime"), "Loadout Script", "Courier New", ui-monospace, monospace`;
const MONO = `ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace`;

/** Where nothing scrolls, code wraps, and a wide table or formula is set smaller: see fit.ts. */
const unscrolled = (body: string, table = "1em"): string => `
${body} table { display: table; width: auto; overflow: visible; font-size: calc(${table} * var(--wide, 1)); }
${body}.md-theme-github :is(th, td) { padding: calc(6px * var(--wide, 1)) calc(13px * var(--wide, 1)); }
${body} table[data-tight] :is(th, td) { padding-inline: 0.2em; overflow-wrap: anywhere; }
${body} .md-math-block { overflow: visible; font-size: calc(1em * var(--wide, 1)); }
${body} pre, ${body} .md-mermaid { overflow: visible; }
${body} pre, ${body} pre code { white-space: pre-wrap; overflow-wrap: anywhere; }`;

/** A tick, drawn in the colour of the paper. */
const TICK = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3.2 8.4 6.6 12 13 4.4' fill='none' stroke='%23fff' stroke-width='2.4'/%3E%3C/svg%3E")`;

export const documentCss = `
.md-body {
  --md-fg: #1f2328;
  --md-muted: #59636e;
  --md-border: #d1d9e0;
  --md-subtle: #f6f8fa;
  --md-link: #0969da;
  --md-code-bg: rgba(129, 139, 152, 0.14);
  --md-mark: #fff3a3;
  --md-font: ${SANS};
  --md-heading-font: inherit;
  --md-mono: ${MONO};
  --md-size: 16px;
  --md-leading: 1.6;
  --md-gap: 1em;
  --md-corner: 6px;
  --hl-comment: #59636e; --hl-keyword: #cf222e; --hl-string: #0a3069; --hl-number: #0550ae;
  --hl-title: #6639ba; --hl-attr: #0550ae; --hl-built: #953800; --hl-tag: #116329;
  --hl-add-fg: #116329; --hl-add-bg: #dafbe1; --hl-del-fg: #82071e; --hl-del-bg: #ffebe9;
  color: var(--md-fg);
  font-family: var(--md-font);
  font-size: var(--md-size);
  line-height: var(--md-leading);
  overflow-wrap: break-word;
  text-align: start;
  -webkit-text-size-adjust: 100%;
}
.md-body > :first-child { margin-top: 0 !important; }
.md-body > :last-child { margin-bottom: 0 !important; }
.md-body p, .md-body blockquote, .md-body ul, .md-body ol, .md-body dl, .md-body table, .md-body pre,
.md-body details, .md-body figure, .md-body .md-math-block, .md-body .md-mermaid, .md-body .md-front {
  margin: 0 0 var(--md-gap);
}
.md-body p { text-wrap: pretty; }
.md-body h1, .md-body .md-h1, .md-body h2, .md-body h3, .md-body h4, .md-body h5, .md-body h6 {
  margin: 1.5em 0 0.6em;
  font-family: var(--md-heading-font);
  font-weight: 600;
  line-height: 1.25;
  text-wrap: balance;
  scroll-margin-top: 24px;
}
.md-body h1, .md-body .md-h1 { font-size: 2em; padding-bottom: 0.3em; border-bottom: 1px solid var(--md-border); }
.md-body h2 { font-size: 1.5em; padding-bottom: 0.3em; border-bottom: 1px solid var(--md-border); }
.md-body h3 { font-size: 1.25em; }
.md-body h4 { font-size: 1em; }
.md-body h5 { font-size: 0.875em; }
.md-body h6 { font-size: 0.85em; color: var(--md-muted); }
.md-body a { color: var(--md-link); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 0.18em; }
.md-body a:hover { text-decoration-thickness: 2px; }
.md-body strong { font-weight: 650; }
.md-body em { font-style: italic; }
.md-body del { text-decoration: line-through; color: var(--md-muted); }
.md-body mark { background: var(--md-mark); color: inherit; padding: 0.05em 0.2em; }
.md-body hr { height: 0; margin: 1.5em 0; border: 0; border-top: 2px solid var(--md-border); }
.md-body ul, .md-body ol { padding-inline-start: 2em; }
.md-body ul { list-style: disc; }
.md-body ul ul { list-style: circle; }
.md-body ul ul ul { list-style: square; }
.md-body ol { list-style: decimal; }
.md-body ol ol { list-style: lower-alpha; }
.md-body ol ol ol { list-style: lower-roman; }
.md-body li { margin: 0.25em 0; }
.md-body li > p { margin: 0.5em 0; }
.md-body li > ul, .md-body li > ol { margin: 0.25em 0 0; }
.md-body ul.contains-task-list { list-style: none; padding-inline-start: 1.7em; }
.md-body li.task-list-item { list-style: none; }
.md-body .task-list-item-checkbox {
  appearance: none; -webkit-appearance: none; box-sizing: border-box; width: 0.95em; height: 0.95em;
  margin-block: 0; margin-inline: -1.6em 0.65em; vertical-align: -0.12em; font: inherit;
  border: 1.5px solid var(--md-muted); border-radius: 2px; background: none;
}
.md-body .task-list-item-checkbox:checked { border-color: var(--md-link); background: var(--md-link) ${TICK} center / 100% no-repeat; }
.md-body .task-list-item-checkbox:not([disabled]) { cursor: pointer; }
.md-body blockquote { padding: 0 1em; color: var(--md-muted); border-inline-start: 0.25em solid var(--md-border); }
.md-body blockquote > :last-child { margin-bottom: 0; }
.md-body img, .md-body video { max-width: 100%; height: auto; border-radius: var(--md-corner); }
.md-body img.md-missing-image {
  display: inline-block; padding: 0.4em 0.7em; border: 1px dashed var(--md-border); color: var(--md-muted); font-size: 0.85em;
}
.md-body table {
  display: block; width: max-content; max-width: 100%; overflow-x: auto; border-collapse: collapse; border-spacing: 0;
  font-variant-numeric: tabular-nums;
}
.md-body th, .md-body td { padding: 6px 13px; border: 1px solid var(--md-border); text-align: start; }
.md-body th { font-weight: 600; background: var(--md-subtle); }
.md-body tr:nth-child(2n) td { background: color-mix(in srgb, var(--md-subtle) 55%, transparent); }
.md-body :is(th, td):empty::before { content: "\\a0"; }
.md-body pre, .md-body code, .md-body kbd, .md-body .md-math { direction: ltr; unicode-bidi: isolate; }
.md-body pre { text-align: left; }
.md-body code, .md-body kbd, .md-body samp, .md-body pre { font-family: var(--md-mono); }
.md-body code { padding: 0.2em 0.4em; font-size: 0.85em; background: var(--md-code-bg); border-radius: var(--md-corner); }
.md-body pre {
  padding: 14px 16px; overflow-x: auto; font-size: 0.85em; line-height: 1.5; background: var(--md-subtle);
  border: 1px solid color-mix(in srgb, var(--md-border) 60%, transparent); border-radius: var(--md-corner); tab-size: 2;
}
.md-body pre code { padding: 0; font-size: inherit; background: none; border-radius: 0; white-space: pre; }
.md-body kbd {
  padding: 0.15em 0.4em; font-size: 0.8em; background: var(--md-subtle); border: 1px solid var(--md-border);
  border-bottom-width: 2px; border-radius: 4px;
}
.md-body details { padding: 0.6em 0.9em; border: 1px solid var(--md-border); border-radius: var(--md-corner); }
.md-body summary { cursor: pointer; font-weight: 600; }
.md-body details[open] > summary { margin-bottom: 0.6em; }
.md-body sup, .md-body sub { font-size: 0.75em; line-height: 0; }
.md-body .footnote-ref a { padding: 0 0.15em; text-decoration: none; }
.md-body hr.footnotes-sep { margin-top: 2.5em; border-top-width: 1px; }
.md-body .footnotes { color: var(--md-muted); font-size: 0.875em; }
.md-body .footnotes ol { padding-inline-start: 1.6em; }
.md-body .footnote-backref { margin-inline-start: 0.25em; font-family: var(--md-mono); text-decoration: none; }
.md-body .md-front {
  display: grid; grid-template-columns: max-content 1fr; gap: 0.15em 1.2em; padding: 0.7em 0; font-size: 0.875em;
  border-block: 1px solid var(--md-border); color: var(--md-muted);
}
.md-body .md-front dt { font-weight: 600; }
.md-body .md-front dd { margin: 0; }
.md-body .md-math-block { overflow-x: auto; overflow-y: hidden; padding: 0.25em 0; text-align: center; }
.md-body .md-math-block:not([data-rendered]), .md-body .md-math:not([data-rendered]) { font-family: var(--md-mono); font-size: 0.85em; color: var(--md-muted); }
.md-body { --md-wrong: #a3221c; }
.md-body .md-math-error { color: var(--md-wrong); font-family: var(--md-mono); font-size: 0.85em; }
.md-body .katex { font-size: 1.1em; }
.md-body math { font-size: 1.1em; }
.md-body .md-mermaid { overflow-x: auto; text-align: center; transition: opacity 120ms; }
.md-body .md-mermaid svg { max-width: 100%; height: auto; }
.md-body .md-mermaid.md-pending { opacity: 0.55; }
.md-body .md-mermaid > pre { text-align: left; }
.md-body .md-diagram-error {
  margin: 0 0 0.5em; padding: 0.5em 0.8em; text-align: start; font-size: 0.85em; color: #8f1d17; background: #fdeceb;
}

/* Book: Literata on white, for anything that will be read */
.md-body.md-theme-serif {
  --md-fg: #16242b; --md-muted: #4c5f69; --md-border: #c3d5dd; --md-subtle: #eff6f9; --md-link: #00729c;
  --md-code-bg: #e9f3f7; --md-mark: #c9e9f5;
  --md-font: ${BOOK};
  --md-heading-font: ${BOOK};
  --md-mono: ${TYPED};
  --md-size: 18px; --md-leading: 1.62; --md-gap: 1.05em; --md-corner: 0px;
  --hl-comment: #56707c; --hl-keyword: #00729c; --hl-string: #1d6b45; --hl-number: #8a4b00;
  --hl-title: #16242b; --hl-attr: #4d4a9c; --hl-built: #8a4b00; --hl-tag: #00729c;
  font-optical-sizing: auto;
}
.md-body.md-theme-serif h1, .md-body.md-theme-serif .md-h1, .md-body.md-theme-serif h2 { border-bottom: 0; padding-bottom: 0; }
.md-body.md-theme-serif h1, .md-body.md-theme-serif .md-h1 { font-size: 2.5em; line-height: 1.08; letter-spacing: -0.015em; margin-bottom: 0.55em; }
.md-body.md-theme-serif h2 { font-size: 1.55em; line-height: 1.18; letter-spacing: -0.008em; margin: 1.7em 0 0.55em; }
.md-body.md-theme-serif h3 { font-size: 1.2em; }
.md-body.md-theme-serif blockquote { padding-inline: 1.3em 0; font-style: italic; border-inline-start: 2px solid var(--md-link); }
.md-body.md-theme-serif hr { width: 5em; margin: 2.4em auto; border-top: 1.5px solid var(--md-fg); }
.md-body.md-theme-serif hr.footnotes-sep { width: 100%; margin: 2.6em 0 1.2em; border-top: 1px solid var(--md-border); }
.md-body.md-theme-serif th, .md-body.md-theme-serif td { padding: 0.45em 0; padding-inline-end: 1.8em; border: 0; border-bottom: 1px solid var(--md-border); }
.md-body.md-theme-serif :is(th, td):last-child { padding-inline-end: 0; }
.md-body.md-theme-serif th { background: none; border-bottom: 1.5px solid var(--md-fg); vertical-align: bottom; }
.md-body.md-theme-serif tr:nth-child(2n) td { background: none; }
.md-body.md-theme-serif code { padding: 0.05em 0.3em; font-size: 0.94em; }
.md-body.md-theme-serif pre { padding: 1em 1.2em; font-size: 0.9em; line-height: 1.55; border: 0; }
.md-body.md-theme-serif pre code { padding: 0; font-size: inherit; }
.md-body.md-theme-serif details { padding-inline: 0; border-width: 1px 0; }
.md-body.md-theme-serif .hljs-comment, .md-body.md-theme-serif .hljs-quote { font-style: normal; }

/* Compact: dense, for notes and specs */
.md-body.md-theme-compact {
  --md-fg: #16242b; --md-muted: #4c5f69; --md-border: #c3d5dd; --md-subtle: #eff6f9; --md-link: #00729c;
  --md-size: 14px; --md-leading: 1.45; --md-gap: 0.65em; --md-corner: 2px;
  --md-font: ${GROTESK};
}
.md-body.md-theme-compact :is(h1, .md-h1, h2, h3, h4, h5, h6) { margin: 1.1em 0 0.4em; }
.md-body.md-theme-compact :is(h1, .md-h1) { font-size: 1.7em; border-bottom: 2px solid var(--md-fg); }
.md-body.md-theme-compact h2 { font-size: 1.3em; padding-bottom: 0.2em; }
.md-body.md-theme-compact h3 { font-size: 1.1em; }
.md-body.md-theme-compact h4 { font-size: 1em; color: var(--md-muted); }
.md-body.md-theme-compact li { margin: 0.1em 0; }
.md-body.md-theme-compact th, .md-body.md-theme-compact td { padding: 3px 9px; }
.md-body.md-theme-compact pre { padding: 9px 11px; }
.md-body.md-theme-compact hr { margin: 1em 0; border-top-width: 1px; }

/* Code highlighting */
.md-body .hljs-comment, .md-body .hljs-quote, .md-body .hljs-meta { color: var(--hl-comment); font-style: italic; }
.md-body .hljs-keyword, .md-body .hljs-selector-tag, .md-body .hljs-literal, .md-body .hljs-doctag, .md-body .hljs-type { color: var(--hl-keyword); }
.md-body .hljs-string, .md-body .hljs-regexp, .md-body .hljs-symbol, .md-body .hljs-char { color: var(--hl-string); }
.md-body .hljs-number, .md-body .hljs-variable, .md-body .hljs-template-variable, .md-body .hljs-link { color: var(--hl-number); }
.md-body .hljs-title, .md-body .hljs-section, .md-body .hljs-selector-id, .md-body .hljs-selector-class { color: var(--hl-title); }
.md-body .hljs-attr, .md-body .hljs-attribute, .md-body .hljs-property, .md-body .hljs-params { color: var(--hl-attr); }
.md-body .hljs-built_in, .md-body .hljs-bullet, .md-body .hljs-subst { color: var(--hl-built); }
.md-body .hljs-name, .md-body .hljs-tag { color: var(--hl-tag); }
.md-body .hljs-addition { color: var(--hl-add-fg); background: var(--hl-add-bg); }
.md-body .hljs-deletion { color: var(--hl-del-fg); background: var(--hl-del-bg); }
.md-body .hljs-emphasis { font-style: italic; }
.md-body .hljs-strong { font-weight: 600; }
`;

/** Dark colours, applied only inside the app. What leaves it is always light, so that it prints well. */
export const documentDarkCss = `
.dark .md-body:not(.md-light) {
  --md-fg: #e6e8eb; --md-muted: #a3aeb8; --md-border: #3a4a54; --md-subtle: #1c2f39; --md-link: #6cc7e6;
  --md-code-bg: rgba(140, 165, 178, 0.2); --md-mark: #1f5a70;
  --hl-comment: #93a4af; --hl-keyword: #ff8d84; --hl-string: #a5d6ff; --hl-number: #8cccff;
  --hl-title: #d2b3ff; --hl-attr: #8cccff; --hl-built: #ffb574; --hl-tag: #86e595;
  --hl-add-fg: #aff5b4; --hl-add-bg: #033a16; --hl-del-fg: #ffdcd7; --hl-del-bg: #67060c;
}
.dark .md-body:is(.md-theme-serif, .md-theme-compact):not(.md-light) {
  --md-fg: #e4eff3; --md-muted: #a2b8c2; --md-border: #35505d; --md-subtle: #1b323d; --md-link: #6cc7e6;
  --md-code-bg: #1f3a46; --md-mark: #1f5a70;
}
.dark .md-body.md-theme-serif:not(.md-light) {
  --hl-comment: #92acb8; --hl-keyword: #6cc7e6; --hl-string: #8fd6ac; --hl-number: #f0bd83;
  --hl-title: #e4eff3; --hl-attr: #bcb6f5; --hl-built: #f0bd83; --hl-tag: #6cc7e6;
}
.dark .md-body:not(.md-light) .task-list-item-checkbox:checked { background-image: ${TICK.replace("%23fff", "%2316272f")}; }
.dark .md-body:not(.md-light) .md-diagram-error { color: #ffdcd7; background: #4b1a18; }
.dark .md-body:not(.md-light) { --md-wrong: #ff9d94; }
`;

/** The frame of a page that stands in a file of its own. */
export const exportPageCss = `
*, *::before, *::after { box-sizing: border-box; }
html { background: #fff; }
body { margin: 0; padding: 56px 24px 80px; background: #fff; }
.md-body { max-width: 820px; margin: 0 auto; }
.md-body.md-theme-serif { max-width: 680px; }
@page {
  margin: 20mm 18mm 22mm;
  @bottom-center { content: counter(page); font-family: ${SANS}; font-size: 9pt; color: #56707c; }
}
`;

/** What is different on paper. It stands after the rules for documents, because it has to win over them. */
export const exportPaperCss = `
@media print {
  html, body { background: none; }
  body { padding: 0; }
  .md-body, .md-body.md-theme-serif { max-width: none; font-size: 11.5pt; }
  .md-body.md-theme-compact { font-size: 10pt; }
  ${unscrolled(".md-body").trim().replaceAll("\n", "\n  ")}
  .md-body h1, .md-body h2, .md-body h3, .md-body h4, .md-body h5, .md-body h6 { break-after: avoid; }
  .md-body pre, .md-body blockquote, .md-body table, .md-body img, .md-body figure, .md-body tr,
  .md-body .md-mermaid, .md-body .md-math-block { break-inside: avoid; }
  .md-body p, .md-body li { orphans: 3; widows: 3; }
  .md-body .footnote-backref { display: none; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;

/**
 * A slide is a stage of 1280 by 720 with one part of the document on it. Type starts large and is
 * made smaller by the player until everything fits.
 */
export const slideCss = `
.md-stage {
  position: relative; box-sizing: border-box; display: grid; align-content: center; width: 1280px; height: 720px;
  /* What does not fit is missing at the end, never at the start. */
  align-content: safe center;
  padding: 64px 104px 76px; overflow: hidden; background: var(--slide-paper, #fff);
}
.md-stage > .md-body { max-width: none; min-width: 0; margin: 0; font-size: calc(var(--md-size) * var(--fit, 1)); --md-size: 32px; --md-leading: 1.45; --md-gap: 0.75em; }
.md-stage > .md-body.md-theme-compact { --md-size: 28px; }
.md-stage > .md-body.md-cover { --md-size: 40px; --md-leading: 1.35; }
.md-stage > .md-body.md-cover :is(h1, .md-h1) { font-size: 2.6em; line-height: 1.04; }
.md-stage > .md-body :is(h1, .md-h1) { border-bottom: 0; padding-bottom: 0; }
.md-stage > .md-body h2 { font-size: 1.6em; border-bottom: 0; padding-bottom: 0; }
${unscrolled(".md-stage > .md-body", "0.86em").trim()}
.md-stage > .md-body pre { font-size: 0.72em; }
.md-stage > .md-body img { max-height: 440px; width: auto; object-fit: contain; }
.md-stage > .md-body .md-mermaid svg { max-height: 480px; }
.md-stage > .md-body hr.footnotes-sep { width: 5em; margin: 1.2em 0 0.7em; }
.md-stage > .md-body .footnotes { font-size: 0.6em; }
.md-stage > .md-body .footnote-backref { display: none; }
`;
