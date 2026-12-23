# MarkdownPad

**Live site: [markdownpad.deadlymind.com](https://markdownpad.deadlymind.com)**

A free Markdown editor with live preview and export that runs entirely in the browser. There is no backend, database, authentication or paid API: documents are written, rendered, stored and exported on the user's device.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and the new one. The button in the header changes between them, and a cookie remembers the choice. This branch holds the classic design; the new one is in the branch [`new-design`](https://github.com/Deadlymind/markdownpad/tree/new-design). `.github/workflows/publish.yml` builds both and publishes them together, and `src/design/` explains how the change works.

## Features

- **Split view**: Markdown source on the left, rendered preview on the right, with synchronised scrolling in both directions and a draggable divider. Four view modes: editor only, split, preview only and distraction-free (`Alt+1` to `Alt+4`).
- **GitHub-flavoured Markdown**: tables with column alignment, task lists (tick them in the preview and the source updates), strikethrough, footnotes, autolinks and fenced code with syntax highlighting.
- **Maths and diagrams**: `$…$` and `$$…$$` maths with KaTeX, and `mermaid` code blocks as diagrams. Both libraries, and the syntax highlighter, are loaded only when a document needs them, and each can be switched off.
- **Safe rendering**: the rendered HTML is sanitised with DOMPurify before it reaches the page, so pasted or opened Markdown cannot run scripts. Script tags, event handlers such as `onerror`, `javascript:` links, iframes, forms and page-wide styles are all removed.
- **Formatting toolbar and shortcuts**: bold, italic, strikethrough, inline code, headings, links, images, bulleted, numbered and task lists, quotes, code blocks, tables and horizontal rules. Edits go through the browser's own undo history, so `Ctrl+Z` works across all of them.
- **Smart editing**: lists, task lists and quotes continue on Enter and end on an empty item; Tab and Shift+Tab indent and outdent, renumbering ordered items.
- **Find and replace**: match case, whole word and regular expressions, with every match highlighted in the editor. Replace all is a single undo step.
- **Images**: paste a screenshot or drop an image to embed it. Images are stored in the browser (IndexedDB), referenced as `attachment:…` so the source stays readable, and embedded into every export.
- **Paste rich text**: HTML copied from a web page, Word or Google Docs is converted to Markdown (headings, emphasis, links, lists and tables). This can be switched off.
- **Documents**: any number of documents in a sidebar, saved automatically as you type. Rename, duplicate, download, delete (with undo) and search across all documents with highlighted results.
- **Open files**: `.md`, `.markdown` and `.txt` files by picker or drag and drop, several at once. Images embedded in a file as data URLs are moved into local image storage.
- **Export**: Markdown (`.md`, with images embedded so the file is self-contained), a standalone styled HTML file (no scripts, images embedded, maths as MathML, diagrams as inline SVG), PDF through the browser's print dialog with a clean print stylesheet and page numbers, and copy as rich text, HTML or Markdown.
- **Counts and navigation**: live word, character, line and reading-time counts (and for the selection), an outline panel built from headings, and a table of contents generator that inserts or updates a `<!-- toc -->` block.
- **Preview themes**: GitHub-like, serif and compact. The chosen theme is used for HTML and PDF exports too.
- **Sample document**: one document shows every feature, and can be reopened at any time.
- **Pages and SEO**: landing page, FAQ (with FAQPage JSON-LD), privacy policy, light and dark mode, Open Graph image, `sitemap.xml`, `robots.txt` and a web manifest.

## Tech stack

Next.js 16 (App Router, static export) · TypeScript · Tailwind CSS v4 · shadcn/ui (Radix) · markdown-it · DOMPurify · highlight.js · KaTeX · Mermaid · Turndown · IndexedDB · Lucide icons · next-themes · Sonner

## Getting started

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Try http://localhost:3000/editor/?sample=1 to open the sample document.

### Scripts

| Script              | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `npm run dev`       | Starts the development server                                        |
| `npm run build`     | Builds the static site into `out/` (then runs the export fix below)  |
| `npm start`         | Serves `out/` locally (runs `npx serve`)                             |
| `npm run lint`      | Runs ESLint                                                          |
| `npm run typecheck` | Generates route types and runs `tsc --noEmit`                        |
| `npm run check`     | Runs lint, type check and build together                             |

`node scripts/make-assets.mjs` regenerates the Open Graph image, which is drawn by the script.

## Configuration

| Variable               | Purpose                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL` | Your production URL, for example `https://markdownpad.example.com`. Used for canonical URLs, Open Graph, the sitemap and robots.txt. Defaults to `http://localhost:3000`. **Set it at build time.** |

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com npm run build
```

On Windows PowerShell:

```powershell
$env:NEXT_PUBLIC_SITE_URL="https://your-domain.com"; npm run build
```

## Deployment

`next.config.ts` sets `output: "export"`, so `npm run build` produces a fully static site in `out/` that any static host can serve. The site uses trailing slashes (`/editor/` maps to `/editor/index.html`), so no rewrites are needed.

### Vercel

1. Import the repository in Vercel. The Next.js preset is detected automatically.
2. Add the `NEXT_PUBLIC_SITE_URL` environment variable.
3. Deploy. Vercel serves the static export.

### Netlify

- Build command: `npm run build`
- Publish directory: `out`
- Environment variable: `NEXT_PUBLIC_SITE_URL`

### Cloudflare Pages

- Framework preset: None
- Build command: `npm run build`
- Build output directory: `out`
- Environment variables: `NEXT_PUBLIC_SITE_URL`, and `NODE_VERSION=20` if needed

### GitHub Pages

Deploy the `out/` folder, for example with the `actions/upload-pages-artifact` and `actions/deploy-pages` actions after running `npm ci && npm run build`. Add an empty `out/.nojekyll` file so the `_next` folder is served.

The site expects to be served from the root of a domain (a custom domain or a `username.github.io` repository). To serve it from a project subpath such as `/markdownpad`, add `basePath: "/markdownpad"` to `next.config.ts`, include the subpath in `NEXT_PUBLIC_SITE_URL`, and update the absolute paths in `src/app/manifest.ts` and the sitemap link in `src/components/site/site-footer.tsx`.

### Any other static host (S3, nginx, Apache, …)

Upload the contents of `out/`. Serve `404.html` for unknown paths. For nginx:

```nginx
location / {
  try_files $uri $uri/ $uri.html =404;
}
error_page 404 /404.html;
```

### Building on Windows

Next.js 16.5 writes the per-page prefetch files of a static export with Windows path separators, which breaks client-side navigation (the next page stays empty). `scripts/fix-export.mjs` runs automatically after `npm run build` and renames those files. It does nothing on macOS and Linux, where the export is already correct.

## Project structure

```
src/
  app/
    (site)/               Landing page, FAQ and privacy, with the site header and footer
    editor/               The editor (/editor), full height, without the site chrome
    layout.tsx            Root layout, metadata, fonts, theme and toasts
    sitemap.ts, robots.ts, manifest.ts, icon.svg
  components/
    editor/
      editor-app.tsx      The shell: documents, view modes, shortcuts, files, paste, export
      source-editor.tsx   Textarea with a mirror layer for find highlights and line positions
      preview-pane.tsx    Sanitised preview, task toggles, in-page links
      hooks.ts            Scroll sync between the two panes, debouncing
      app-bar.tsx, toolbar.tsx, sidebar.tsx, find-bar.tsx
    site/                 Header, footer, logo, theme toggle
    ui/                   shadcn/ui components
  lib/
    markdown/
      engine.ts           markdown-it setup: GFM, footnotes, maths, task lists, source line anchors
      sanitize.ts         DOMPurify configuration and hooks
      enhance.ts          After sanitising: local images, KaTeX, Mermaid
      styles.ts           Document themes, shared by the preview and the exports
      export.ts           Markdown, HTML, print and clipboard exports; image import
      html-to-markdown.ts Rich-text paste conversion (Turndown)
      toc.ts, stats.ts    Table of contents and counts
      sample.ts           The sample document
    editor/
      commands.ts         Pure edit commands: formatting, lists, indent, tables
      find.ts             Find and replace
    storage/
      db.ts               IndexedDB wrapper with an in-memory fallback
      doc-store.ts        Documents: autosave, rename, duplicate, delete and restore
      images.ts           Embedded images
      bare.ts             Takes the camera's notes, such as the place, out of a picture file
    settings.ts           Saved preferences
scripts/
  make-assets.mjs         Generates the Open Graph image
  fix-export.mjs          Post-build fix for static exports built on Windows
public/
  og.png                  Open Graph image
```

### How rendering stays safe

Markdown is turned into HTML by markdown-it, and that HTML is passed through DOMPurify before it is put on the page. The sanitiser removes scripts, event handler attributes, `javascript:` and `data:` links, iframes, objects, forms and `<style>`, keeps only a short list of class names, and allows inline `style` only for table cell alignment, so a document cannot restyle or cover the app. Maths and diagrams are rendered after sanitising, from the text of their placeholders: KaTeX runs with `trust: false` and Mermaid with `securityLevel: "strict"`. Links open in a new tab with `rel="noopener noreferrer nofollow"`. The HTML export goes through the same sanitiser and contains no scripts.

### How the editor works

The editor is a plain `<textarea>`, which keeps native spell check, IME input, mobile keyboards and accessibility. Formatting commands are pure functions that return a new text and selection, applied with `document.execCommand("insertText")` so that the browser's undo history stays intact. A mirror layer behind the textarea, laid out with the same font and wrapping, draws find highlights and supplies the pixel position of each source line. markdown-it records the source line of every block as a `data-line` attribute, and scroll sync interpolates between those anchors in both panes.

## Privacy

Nothing a user writes, opens or pastes is sent anywhere. The app is static HTML, CSS and JavaScript. Documents and embedded images are stored in the browser's IndexedDB; the theme, the editor preferences and the id of the last open document are stored in `localStorage`. Exports are generated as local downloads or handed to the browser's own print dialog. Clearing site data for the page removes everything. What a camera or a program wrote into a picture, such as the place, the time and the name of the phone, is taken out before it is stored or exported, without touching a pixel.

## Limitations

- Documents live in one browser on one device. There is no sync, so export anything that needs to exist elsewhere, and note that clearing browsing data deletes it.
- PDF export uses the browser's print dialog ("Save as PDF"). Page headers and footers added by the browser are switched off where the browser allows it; Firefox and Safari may need them unticked in the dialog.
- Scroll sync is based on block positions, so it is approximate inside very tall blocks such as long code listings or large diagrams.
- Very large documents (hundreds of thousands of characters) stay editable, but the preview is re-rendered in full after each pause in typing.
- Copy as rich text needs the asynchronous Clipboard API (current Chrome, Edge, Firefox and Safari) and a secure context (HTTPS or localhost).
- The site has no service worker. It keeps working if the connection drops while it is open, but opening it afresh needs a connection, and maths, diagrams and code highlighting must have been loaded once.
