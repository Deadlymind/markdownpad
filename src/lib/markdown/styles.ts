/**
 * The stylesheet for rendered documents. It is kept as a string because it is used twice: the
 * app injects it for the live preview, and exported HTML and PDF files embed it so they look the
 * same without any external file.
 */

const SANS = `-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"`;
const SERIF = `var(--font-newsreader, "Newsreader"), "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif`;
const MONO = `var(--font-jetbrains, "JetBrains Mono"), ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace`;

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
  --hl-comment: #59636e; --hl-keyword: #cf222e; --hl-string: #0a3069; --hl-number: #0550ae;
  --hl-title: #6639ba; --hl-attr: #0550ae; --hl-built: #953800; --hl-tag: #116329;
  --hl-add-fg: #116329; --hl-add-bg: #dafbe1; --hl-del-fg: #82071e; --hl-del-bg: #ffebe9;
  color: var(--md-fg);
  font-family: var(--md-font);
  font-size: var(--md-size);
  line-height: var(--md-leading);
  overflow-wrap: break-word;
  -webkit-text-size-adjust: 100%;
}
.md-body > :first-child { margin-top: 0 !important; }
.md-body > :last-child { margin-bottom: 0 !important; }
.md-body p, .md-body blockquote, .md-body ul, .md-body ol, .md-body dl, .md-body table, .md-body pre,
.md-body details, .md-body figure, .md-body .md-math-block, .md-body .md-mermaid {
  margin: 0 0 var(--md-gap);
}
.md-body h1, .md-body h2, .md-body h3, .md-body h4, .md-body h5, .md-body h6 {
  margin: 1.5em 0 0.6em;
  font-family: var(--md-heading-font);
  font-weight: 600;
  line-height: 1.25;
  scroll-margin-top: 12px;
}
.md-body h1 { font-size: 2em; padding-bottom: 0.3em; border-bottom: 1px solid var(--md-border); }
.md-body h2 { font-size: 1.5em; padding-bottom: 0.3em; border-bottom: 1px solid var(--md-border); }
.md-body h3 { font-size: 1.25em; }
.md-body h4 { font-size: 1em; }
.md-body h5 { font-size: 0.875em; }
.md-body h6 { font-size: 0.85em; color: var(--md-muted); }
.md-body a { color: var(--md-link); text-decoration: none; }
.md-body a:hover { text-decoration: underline; }
.md-body strong { font-weight: 600; }
.md-body em { font-style: italic; }
.md-body del { text-decoration: line-through; color: var(--md-muted); }
.md-body mark { background: var(--md-mark); color: inherit; padding: 0.05em 0.2em; border-radius: 3px; }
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
.md-body ul.contains-task-list { list-style: none; padding-inline-start: 1.6em; }
.md-body li.task-list-item { list-style: none; }
.md-body .task-list-item-checkbox {
  width: 1em; height: 1em; margin: 0 0.45em 0.2em -1.45em; vertical-align: middle; accent-color: var(--md-link);
}
.md-body blockquote { padding: 0 1em; color: var(--md-muted); border-inline-start: 0.25em solid var(--md-border); }
.md-body blockquote > :last-child { margin-bottom: 0; }
.md-body img, .md-body video { max-width: 100%; height: auto; border-radius: 6px; }
.md-body img.md-missing-image {
  display: inline-block; padding: 0.4em 0.7em; border: 1px dashed var(--md-border); color: var(--md-muted); font-size: 0.85em;
}
.md-body table { display: block; width: max-content; max-width: 100%; overflow-x: auto; border-collapse: collapse; border-spacing: 0; }
.md-body th, .md-body td { padding: 6px 13px; border: 1px solid var(--md-border); text-align: start; }
.md-body th { font-weight: 600; background: var(--md-subtle); }
.md-body tr:nth-child(2n) td { background: color-mix(in srgb, var(--md-subtle) 55%, transparent); }
.md-body pre, .md-body code, .md-body kbd, .md-body .md-math { direction: ltr; unicode-bidi: isolate; }
.md-body pre { text-align: left; }
.md-body code, .md-body kbd, .md-body samp, .md-body pre { font-family: var(--md-mono); }
.md-body code { padding: 0.2em 0.4em; font-size: 0.85em; background: var(--md-code-bg); border-radius: 6px; }
.md-body pre {
  padding: 14px 16px; overflow-x: auto; font-size: 0.85em; line-height: 1.5; background: var(--md-subtle);
  border: 1px solid color-mix(in srgb, var(--md-border) 60%, transparent); border-radius: 8px; tab-size: 2;
}
.md-body pre code { padding: 0; font-size: inherit; background: none; border-radius: 0; white-space: pre; }
.md-body kbd {
  padding: 0.15em 0.4em; font-size: 0.8em; background: var(--md-subtle); border: 1px solid var(--md-border);
  border-bottom-width: 2px; border-radius: 5px;
}
.md-body details { padding: 0.6em 0.9em; border: 1px solid var(--md-border); border-radius: 8px; }
.md-body summary { cursor: pointer; font-weight: 600; }
.md-body details[open] > summary { margin-bottom: 0.6em; }
.md-body sup, .md-body sub { font-size: 0.75em; line-height: 0; }
.md-body .footnote-ref a { padding: 0 0.15em; }
.md-body hr.footnotes-sep { margin-top: 2.5em; border-top-width: 1px; }
.md-body .footnotes { color: var(--md-muted); font-size: 0.875em; }
.md-body .footnotes ol { padding-inline-start: 1.6em; }
.md-body .footnote-backref { margin-inline-start: 0.25em; font-family: var(--md-mono); }
.md-body .md-math-block { overflow-x: auto; overflow-y: hidden; padding: 0.25em 0; text-align: center; }
.md-body .md-math-block:not([data-rendered]), .md-body .md-math:not([data-rendered]) { font-family: var(--md-mono); font-size: 0.85em; color: var(--md-muted); }
.md-body .md-math-error { color: #cf222e; font-family: var(--md-mono); font-size: 0.85em; }
.md-body math { font-size: 1.1em; }
.md-body .md-mermaid { overflow-x: auto; text-align: center; transition: opacity 120ms; }
.md-body .md-mermaid svg { max-width: 100%; height: auto; }
.md-body .md-mermaid.md-pending { opacity: 0.55; }
.md-body .md-mermaid > pre { text-align: left; }
.md-body .md-diagram-error {
  margin: 0 0 0.5em; padding: 0.5em 0.8em; text-align: start; font-size: 0.85em; color: #82071e; background: #ffebe9;
  border-radius: 6px;
}

/* Serif: bookish, for long reads */
.md-body.md-theme-serif {
  --md-fg: #2a2520; --md-muted: #6b6259; --md-border: #ddd5c8; --md-subtle: #f7f3ec; --md-link: #9a3b12;
  --md-code-bg: rgba(140, 120, 90, 0.16);
  --md-font: ${SERIF};
  --md-heading-font: ${SERIF};
  --md-size: 18px; --md-leading: 1.72; --md-gap: 1.15em;
}
.md-body.md-theme-serif h1, .md-body.md-theme-serif h2 { border-bottom: 0; padding-bottom: 0; font-weight: 600; letter-spacing: -0.01em; }
.md-body.md-theme-serif h1 { font-size: 2.3em; }
.md-body.md-theme-serif h2 { font-size: 1.6em; margin-top: 1.8em; }
.md-body.md-theme-serif blockquote { font-style: italic; border-inline-start-width: 2px; border-inline-start-color: var(--md-link); }
.md-body.md-theme-serif a { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 0.18em; }
.md-body.md-theme-serif hr { width: 30%; margin-left: auto; margin-right: auto; border-top-width: 1px; }
.md-body.md-theme-serif th { background: none; border-width: 0 0 2px; }
.md-body.md-theme-serif td { border-width: 0 0 1px; }
.md-body.md-theme-serif tr:nth-child(2n) td { background: none; }

/* Compact: dense, for notes and specs */
.md-body.md-theme-compact {
  --md-size: 14px; --md-leading: 1.45; --md-gap: 0.65em; --md-link: #0b6e99;
  --md-font: var(--font-geist-sans, "Geist"), "Inter", ${SANS};
}
.md-body.md-theme-compact h1, .md-body.md-theme-compact h2, .md-body.md-theme-compact h3,
.md-body.md-theme-compact h4, .md-body.md-theme-compact h5, .md-body.md-theme-compact h6 { margin: 1.1em 0 0.4em; }
.md-body.md-theme-compact h1 { font-size: 1.55em; border-bottom-width: 2px; border-bottom-color: var(--md-fg); }
.md-body.md-theme-compact h2 { font-size: 1.25em; padding-bottom: 0.2em; }
.md-body.md-theme-compact h3 { font-size: 1.08em; }
.md-body.md-theme-compact h4 { font-size: 0.95em; text-transform: uppercase; letter-spacing: 0.05em; color: var(--md-muted); }
.md-body.md-theme-compact li { margin: 0.1em 0; }
.md-body.md-theme-compact th, .md-body.md-theme-compact td { padding: 3px 9px; }
.md-body.md-theme-compact pre { padding: 9px 11px; border-radius: 5px; }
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

/** Dark colours, applied only inside the app. Exports are always light so they print well. */
export const documentDarkCss = `
.dark .md-body {
  --md-fg: #e6e8eb; --md-muted: #9aa4af; --md-border: #3a424c; --md-subtle: #1c2128; --md-link: #6cb6ff;
  --md-code-bg: rgba(140, 150, 165, 0.22); --md-mark: #6b5a12;
  --hl-comment: #8b949e; --hl-keyword: #ff7b72; --hl-string: #a5d6ff; --hl-number: #79c0ff;
  --hl-title: #d2a8ff; --hl-attr: #79c0ff; --hl-built: #ffa657; --hl-tag: #7ee787;
  --hl-add-fg: #aff5b4; --hl-add-bg: #033a16; --hl-del-fg: #ffdcd7; --hl-del-bg: #67060c;
}
.dark .md-body.md-theme-serif {
  --md-fg: #ece6dc; --md-muted: #a89f92; --md-border: #453f37; --md-subtle: #25211c; --md-link: #f0a070;
  --md-code-bg: rgba(170, 150, 120, 0.2);
}
.dark .md-body.md-theme-compact { --md-link: #62c0e8; }
.dark .md-body .md-diagram-error { color: #ffdcd7; background: #4b1113; }
.dark .md-body .md-math-error { color: #ff7b72; }
`;

/** Page frame and print rules for standalone HTML files and PDF export. */
export const exportPageCss = `
*, *::before, *::after { box-sizing: border-box; }
html { background: #fff; }
body { margin: 0; padding: 48px 24px 72px; background: #fff; }
.md-body { max-width: 820px; margin: 0 auto; }
.md-body.md-theme-serif { max-width: 720px; }
@page {
  margin: 18mm 16mm 20mm;
  @bottom-center { content: counter(page); font-family: ${SANS}; font-size: 9pt; color: #777; }
}
@media print {
  html, body { background: none; }
  body { padding: 0; }
  .md-body, .md-body.md-theme-serif { max-width: none; font-size: 11.5pt; }
  .md-body.md-theme-compact { font-size: 10pt; }
  .md-body a { color: inherit; text-decoration: underline; }
  .md-body pre { white-space: pre-wrap; overflow: visible; border: 1px solid #d1d9e0; }
  .md-body pre code { white-space: pre-wrap; word-break: break-word; }
  .md-body table { display: table; width: auto; overflow: visible; }
  .md-body h1, .md-body h2, .md-body h3, .md-body h4, .md-body h5, .md-body h6 { break-after: avoid; }
  .md-body pre, .md-body blockquote, .md-body table, .md-body img, .md-body figure, .md-body tr,
  .md-body .md-mermaid, .md-body .md-math-block { break-inside: avoid; }
  .md-body p, .md-body li { orphans: 3; widows: 3; }
  .md-body .footnote-backref { display: none; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;
