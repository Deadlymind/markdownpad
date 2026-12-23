![One document on both sides of a line: Markdown on the left, the typeset page on the right](.github/screenshot.jpg)

# MarkdownPad

A Markdown editor that shows one document twice: typed on one side of a line, typeset on the other. Drag the line and the signs turn into headings, tables, formulas and diagrams.

**[markdownpad.deadlymind.com](https://markdownpad.deadlymind.com)**

It is free, needs no account and has no server. Documents are written, kept and exported on your own device, and the app works offline after the first visit.

## What it can do

**Write**

- One line between the text and the page. Pull it by mouse, touch or arrow keys, or all the way to one side. Both sides scroll together.
- Type `/` at the start of a line for headings, lists, tables, code, formulas, diagrams and everything else that can be put in.
- In a table, Tab goes to the next cell and starts a new row at the end. A small toolbar adds, removes and aligns columns.
- Focus mode dims everything but the paragraph you are in. Typewriter mode keeps the line you write in the middle of the screen. A quiet view hides every control.
- Lists, quotes and tasks go on by themselves. Boxes ticked on the page are ticked in the text.
- Find and replace with match case, whole word and regular expressions, undone in one step.
- Undo goes back a sentence or a command at a time. Every document has its own steps, and they outlast a change of view.
- Paste a screenshot, drop a picture, or paste formatted text from Word, Google Docs or a web page and get Markdown.

**Keep**

- Any number of documents, saved as you type, with folders, search through all of them and an outline.
- Open Markdown, plain text and HTML files, several at once or packed in a ZIP file, or drop them on the window.
- All documents in one ZIP file, with their folders and pictures, to keep as a backup or to open in another browser.
- Earlier versions of each document, kept without being asked for. Compare one with the text of today word by word, give it a name, or restore it.
- Templates for minutes, a readme, a letter, a recipe and slides.

**Hand over**

- Slides: three dashes on a line of their own start the next one. Show them full screen, or save them as one HTML file that runs in any browser and prints one slide to a page.
- A web page in one file, with typefaces, pictures, formulas and diagrams inside and no scripts.
- PDF or paper through the print dialog, laid out for A4 or Letter with page numbers.
- Rich text for email and word processors, HTML source, or the Markdown itself with its pictures.

It reads CommonMark and the GitHub extensions (tables, task lists, strikethrough, autolinks), footnotes, code in colour, KaTeX formulas and Mermaid diagrams. The interface speaks 20 languages, two of them from right to left, and has a light and a dark theme.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. Both open the same documents and pictures; folders, versions and settings belong to the new one. The branch `new-design` holds the finished state of the new design, [`main`](https://github.com/Deadlymind/markdownpad/tree/main) the classic one. `.github/workflows/publish.yml` on `main` builds both and publishes them together, and `src/design/` explains how the change works.

## Privacy

Nothing you write, open or paste is sent anywhere. Documents, pictures and versions live in the browser's IndexedDB, settings in `localStorage`, and there too the last words of a page that closes before they are stored with the document. "Clear saved work" on the [privacy page](https://markdownpad.deadlymind.com/privacy/) removes all of it. Documents do not travel between devices by themselves, and clearing the browser's site data deletes them, so save a ZIP file of them now and then. What a camera or a program wrote into a picture, such as the place, the time and the name of the phone, is taken out before it is stored or exported, without touching a pixel.

## How it is built

Next.js 16 with a static export, React 19 and TypeScript. Plain CSS with custom properties, no component library. markdown-it, DOMPurify, highlight.js, KaTeX, Mermaid and Turndown do the heavy lifting, and the large ones are fetched only when a document needs them.

```
src/
  app/                 Pages, languages, global styles
  components/home/     The document on both sides of the line
  components/editor/   The writing room: typed side, page, slides, drawer, export
  components/ui/       Menus and tips
  kit/                 What all Loadout apps share: launcher, palette, hand-off, offline use
  lib/editor/          The text box and what stands on it: commands, tables, find, scrolling in step
  lib/live/            Which typed letter belongs to which printed one
  lib/markdown/        Markdown to HTML, sanitising, formulas, diagrams, exports, slides
  lib/compare/         Word-by-word comparison
  lib/storage/         Documents, versions and pictures
e2e/                   Tests in a real browser
public/locales/        The words in 19 languages; the English text is the key
```

Some choices worth knowing:

- **The editor is a plain `<textarea>`.** Spell check, phone keyboards, input methods and screen readers work as everywhere else. A sheet behind it shows the same letters in the same places, with signs in another colour.
- **Undo is the app's own** (`src/lib/editor/steps.ts`). Chrome closes a step whenever something is taken off the page, and here the page changes with every key, so the browser would undo letter by letter.
- **Rendering is safe.** Markdown becomes HTML through markdown-it, and DOMPurify cleans it before it reaches the page, an export or the clipboard. Formulas and diagrams are drawn afterwards from plain text, KaTeX with `trust: false` and Mermaid with `securityLevel: "strict"`.
- **Only what changed is redrawn.** The page is patched block by block while you type, so pictures, diagrams and your place on the page stay where they are.

## Run it yourself

You need Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server at http://localhost:3000 |
| `npm run build` | The static site in `out/` |
| `npm start` | Serves `out/` |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |
| `npm test` | Unit tests of the parts that are not on screen |
| `npm run e2e` | Browser tests against `out/`, after a build |
| `npm run check` | Lint, types, unit tests and build |

Set `NEXT_PUBLIC_SITE_URL` to your own address when you build, for canonical links, the sitemap and link previews. `out/` can be served by any static host from the root of a domain; `404.html` is the page for unknown addresses.

MarkdownPad is one of the free [Loadout](https://deadlymind.com/loadout) apps.
