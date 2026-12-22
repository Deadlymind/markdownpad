import { locale, rtl, t } from "@/i18n";
import { renderMarkdown } from "./engine";
import { buildToc } from "./toc";

export const SAMPLE_IMAGE_ID = "sample-notebook";
export const SAMPLE_TITLE = "Welcome to MarkdownPad";

/** A small illustration stored as a local image, to show how embedded pictures work. */
export const sampleImageSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="260" viewBox="0 0 720 260">
<rect width="720" height="260" rx="18" fill="#fdf6d8"/>
<g fill="none" stroke="#e9dca0" stroke-width="1.5"><path d="M0 52h720M0 92h720M0 132h720M0 172h720M0 212h720"/></g>
<path d="M96 0v260" stroke="#f0a6a0" stroke-width="2"/>
<g fill="#1c1b17"><circle cx="48" cy="52" r="9"/><circle cx="48" cy="132" r="9"/><circle cx="48" cy="212" r="9"/></g>
<g font-family="ui-monospace, Menlo, Consolas, monospace" font-size="26" fill="#1c1b17">
<text x="124" y="84" font-weight="700"># Write here</text>
<text x="124" y="124" fill="#6b6455">**bold**, *italic*, \`code\`</text>
<text x="124" y="164" fill="#6b6455">- [x] tasks and tables</text>
<text x="124" y="204" fill="#6b6455">&gt; and it all stays on your device</text>
</g>
<rect x="124" y="60" width="16" height="30" fill="#f2c200" opacity=".55"/>
<g transform="translate(596 70)"><rect width="84" height="84" rx="20" fill="#f2c200"/><path d="M30 24 24 60M52 24 46 60M20 35h40M17 50h40" stroke="#1c1b17" stroke-width="6.5" stroke-linecap="round"/></g>
</svg>`;

function codeSamples(hello: string, greeting: string): string {
  return `\`\`\`ts
type Doc = { id: string; title: string; content: string };

export function wordCount(doc: Doc): number {
  return doc.content.split(/\\s+/).filter(Boolean).length;
}
\`\`\`

\`\`\`python
def fibonacci(n: int) -> list[int]:
    a, b, out = 0, 1, []
    while len(out) < n:
        out.append(a)
        a, b = b, a + b
    return out
\`\`\`

\`\`\`diff
- const greeting = ${JSON.stringify(hello)};
+ const greeting = ${JSON.stringify(greeting)};
\`\`\``;
}

const equations = `$$
\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}
\\qquad
x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}
$$`;

export const sampleMarkdown = `# Welcome to MarkdownPad

A free Markdown editor that runs **entirely in your browser**. Type on the left and the preview on the right follows along. Nothing you write is uploaded anywhere; documents are saved on this device as you type.

![A lined notepad with Markdown written on it](attachment:${SAMPLE_IMAGE_ID})

<!-- toc -->
- [Text formatting](#text-formatting)
- [Lists and tasks](#lists-and-tasks)
- [Tables](#tables)
- [Code](#code)
- [Maths](#maths)
- [Diagrams](#diagrams)
- [Quotes, footnotes and more](#quotes-footnotes-and-more)
- [Working with documents](#working-with-documents)
- [Keyboard shortcuts](#keyboard-shortcuts)
<!-- /toc -->

## Text formatting

You can write in **bold**, *italic*, ***both***, ~~strikethrough~~ and \`inline code\`. Links can be written out, like [the CommonMark spec](https://commonmark.org), or left bare: https://github.github.com/gfm/ turns into a link by itself.

Select some text and press <kbd>Ctrl</kbd> + <kbd>B</kbd> or use the toolbar. On a Mac, use <kbd>⌘</kbd> instead of <kbd>Ctrl</kbd>.

## Lists and tasks

1. Press <kbd>Enter</kbd> inside a list and the next item is started for you.
2. Press <kbd>Tab</kbd> to indent an item and <kbd>Shift</kbd> + <kbd>Tab</kbd> to move it back.
   - Nested items work
   - as deep as you like
3. Press <kbd>Enter</kbd> on an empty item to leave the list.

Task lists can be ticked right in the preview:

- [x] Write some Markdown
- [x] Watch the preview update
- [ ] Export it as HTML or PDF
- [ ] Paste a screenshot with <kbd>Ctrl</kbd> + <kbd>V</kbd>

## Tables

| Feature          | Shortcut         |      Works offline |
| :--------------- | :--------------: | -----------------: |
| Bold             | \`Ctrl+B\`         |                yes |
| Find and replace | \`Ctrl+F\`         |                yes |
| Export to PDF    | Export menu      |                yes |

Use the table button in the toolbar to insert a new one. Colons in the divider row set the alignment of each column.

## Code

Fenced code blocks are highlighted when you name the language:

${codeSamples("Hello", "Hello, world")}

## Maths

Inline maths goes between dollar signs, like $e^{i\\pi} + 1 = 0$, and display maths between double dollar signs:

${equations}

Prices such as $5 and $10 are left alone. The maths engine (KaTeX) is only downloaded when a document uses it.

## Diagrams

A code block marked \`mermaid\` is drawn as a diagram:

\`\`\`mermaid
flowchart LR
    A[Write Markdown] --> B{Looks good?}
    B -- Yes --> C[Export]
    B -- No --> A
    C --> D[.md]
    C --> E[HTML]
    C --> F[PDF]
\`\`\`

## Quotes, footnotes and more

> The best writing tool is the one that gets out of your way.
>
> Markdown keeps your hands on the keyboard and your attention on the words.

Footnotes keep asides out of the main text.[^1] They are collected at the end of the document.[^note]

[^1]: This is the first footnote.
[^note]: Footnotes can have names, and can contain **formatting** and [links](https://commonmark.org).

Some HTML works too, such as <mark>highlighted text</mark>, H<sub>2</sub>O and x<sup>2</sup>, or a section that folds away:

<details>
<summary>Is pasted HTML safe?</summary>

Yes. Everything is sanitised before it is shown, so scripts and event handlers in pasted Markdown are removed and cannot run.

</details>

---

## Working with documents

- **Sidebar**: every document is listed on the left. Create, rename, duplicate and delete them there, or search through all of them at once.
- **Outline**: the second sidebar tab lists the headings of this document. Click one to jump to it.
- **Open files**: drop a \`.md\` or \`.txt\` file anywhere on the page, or use the Open button.
- **Images**: paste or drop a picture into the editor. It is stored in your browser and embedded when you export.
- **Rich text**: paste from a web page or a word processor and it is converted to Markdown.
- **Export**: download Markdown or a standalone HTML file, save a PDF, or copy the result as HTML or as rich text for an email.
- **Themes**: pick a preview theme (GitHub, Serif or Compact) from the settings menu. Exports use the same theme.

## Keyboard shortcuts

| Action                          | Shortcut                 |
| :------------------------------ | :----------------------- |
| Bold, italic                    | \`Ctrl+B\`, \`Ctrl+I\`       |
| Link                            | \`Ctrl+K\`                 |
| Inline code                     | \`Ctrl+E\`                 |
| Strikethrough                   | \`Ctrl+Shift+X\`           |
| Heading 1 to 6                  | \`Ctrl+Alt+1\` … \`Ctrl+Alt+6\` |
| Numbered, bulleted, task list   | \`Ctrl+Shift+7\`, \`8\`, \`9\` |
| Quote                           | \`Ctrl+Shift+.\`           |
| Find, replace                   | \`Ctrl+F\`, \`Ctrl+H\`       |
| Editor, split, preview, focus   | \`Alt+1\` … \`Alt+4\`        |
| Leave the editor with the keyboard | \`Esc\`, then \`Tab\`    |
`;

// Only built-in prose, example strings and diagram labels follow the UI language.
function notebookSvg() {
  const labels = [
    "# " + t("Write here"),
    `**${t("Bold")}**, *${t("Italic")}*, \`${t("Code")}\``,
    "- [x] " + t("Tasks and tables"),
    "> " + t("Your writing stays on your device."),
  ];
  let line = 0;
  return sampleImageSvg.replace(/<text x="124"([^>]*)>.*?<\/text>/g, (_, attrs: string) => {
    const text = labels[line++];
    const width = line === 4 ? 560 : 440;
    const units = Array.from(text).reduce((n, c) => n + (/[\u3000-\u9fff\uac00-\ud7af]/.test(c) ? 1 : 0.65), 0);
    const size = Math.min(26, Math.floor(width / units));
    const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return `<text x="${rtl() ? 124 + width : 124}" direction="${rtl() ? "rtl" : "ltr"}" font-size="${size}"${attrs}>${escaped}</text>`;
  });
}

export function localizedSample() {
  const lang = locale();
  if (lang === "en") return { title: SAMPLE_TITLE, content: sampleMarkdown, imageId: SAMPLE_IMAGE_ID, svg: sampleImageSvg };
  const title = t(SAMPLE_TITLE);
  const imageId = `${SAMPLE_IMAGE_ID}-${lang}`;
  const keys = (value: string) => value.split("+").map((key) => `<kbd>${key}</kbd>`).join(" + ");
  const shortcuts = [
    [`${t("Bold")}, ${t("Italic")}`, "Ctrl+B, Ctrl+I"],
    [t("Link"), "Ctrl+K"],
    [t("Inline code"), "Ctrl+E"],
    [t("Strikethrough"), "Ctrl+Shift+X"],
    [t("Heading") + " 1–6", "Ctrl+Alt+1 … Ctrl+Alt+6"],
    [[t("Numbered list"), t("Bulleted list"), t("Task list")].join(", "), "Ctrl+Shift+7, 8, 9"],
    [t("Quote"), "Ctrl+Shift+."],
    [`${t("Find")}, ${t("Replace")}`, "Ctrl+F, Ctrl+H"],
    [[t("Editor"), t("Split view"), t("Preview"), t("Distraction-free")].join(", "), "Alt+1 … Alt+4"],
    [t("Leave the editor with the keyboard"), "Esc → Tab"],
  ];
  const body = `# ${title}

**${t("Free online Markdown editor with live preview")}**

${t("Source on the left, the rendered page on the right, scrolling together. Or switch to editor only, preview only or a distraction-free view.")} ${t("Your writing stays on your device.")} ${t("Changes are saved automatically. Use Export to download a file.")}

![${t("A lined notepad with Markdown written on it")}](attachment:${imageId})

<!-- toc -->

## ${t("Formatting")}

**${t("Bold")}**, *${t("Italic")}*, ***${t("Bold")} + ${t("Italic")}***, ~~${t("Strikethrough")}~~, \`${t("Inline code")}\`.
[${t("CommonMark specification")}](https://commonmark.org) · https://github.github.com/gfm/

${t("Select text and press {keys} or use the toolbar. On a Mac, use ⌘ instead of Ctrl.", { keys: keys("Ctrl+B") })}

## ${t("Lists and tasks")}

1. ${t("Press {enter} for the next item.", { enter: keys("Enter") })}
2. ${t("Indent with {tab} and move back with {back}.", { tab: keys("Tab"), back: keys("Shift+Tab") })}
   - ${t("Nested item")}
     - ${t("Nested item")}
3. ${t("Press {enter} on an empty item to leave the list.", { enter: keys("Enter") })}

${t("Tick tasks directly in the preview.")}

- [x] ${t("Write Markdown.")}
- [x] ${t("Watch the preview update")}
- [ ] ${t("Export")} → HTML / PDF
- [ ] ${t("Paste a screenshot")} · ${keys("Ctrl+V")}

## ${t("Tables")}

| ${t("Feature")} | ${t("Shortcut")} | ${t("Works offline once loaded")} |
| :--- | :---: | ---: |
| ${t("Bold")} | \`Ctrl+B\` | ${t("Yes")} |
| ${t("Find and replace")} | \`Ctrl+F\` | ${t("Yes")} |
| ${t("Export")} → PDF | ${t("Export")} | ${t("Yes")} |

${t("Insert a table from the toolbar. Colons in the separator row align the columns.")}

## ${t("Code")}

${t("Specify the language after the opening fence to highlight code.")}

${codeSamples(t("Hello"), t("Hello, world"))}

## ${t("Maths")}

${t("Write LaTeX between dollar signs and KaTeX typesets it. Prices like $5 are left alone.")}

${t("Inline formula")} → $e^{i\\pi} + 1 = 0$

${t("Block formula")} → \`$$ … $$\`

${equations}

## ${t("Diagrams")}

${t("Flowcharts, sequence diagrams and more from a Mermaid code block, drawn as you type.")}

\`\`\`mermaid
flowchart LR
    A["${t("Write Markdown.")}"] --> B{"${t("Looks good?")}"}
    B -- "${t("Yes")}" --> C["${t("Export")}"]
    B -- "${t("No")}" --> A
    C --> D[.md]
    C --> E[HTML]
    C --> F[PDF]
\`\`\`

## ${t("Quotes, footnotes and more")}

> ${t("The best writing tool is the one that gets out of your way.")}
>
> ${t("Markdown keeps your hands on the keyboard and your attention on the words.")}

${t("Footnotes appear at the end of the document.")}[^1] ${t("You can also name them.")}[^note]

[^1]: ${t("This is the first footnote.")}
[^note]: **${t("Formatting")}** · [${t("Link")}](https://commonmark.org)

HTML → <mark>${t("Highlighted text")}</mark>, H<sub>2</sub>O, x<sup>2</sup>

<details>
<summary>${t("Can pasted Markdown run scripts in my browser?")}</summary>

${t("Rendered documents are sanitised: scripts, event handlers and other active content in Markdown are removed before anything is displayed.")}

</details>

---

## ${t("Working with documents")}

- **${t("Documents")}** — ${t("A sidebar of documents with autosave, rename, duplicate, delete and search across all of them.")}
- **${t("Outline")}** — ${t("Jump around by heading, and generate a table of contents that updates with one click.")}
- **${t("Open .md or .txt files")}** — ${t("Markdown and text files open as new documents. Images are embedded where the cursor is.")}
- **${t("Paste or drop images")}** — ${t("Screenshots are stored in your browser and embedded in the file when you export.")}
- **${t("Rich text")}** — ${t("Copy from a web page, Word or Google Docs and it lands as clean Markdown.")}
- **${t("Export")}** — Markdown · ${t("Standalone HTML")} · PDF · ${t("HTML source")} · ${t("Rich text, for email and docs")}
- **${t("Preview themes")}** — ${t("GitHub, Serif and Compact looks, in light and dark. Exports use the theme you picked.")}

## ${t("Keyboard shortcuts")}

| ${t("Action")} | ${t("Shortcut")} |
| :--- | :--- |
${shortcuts.map(([action, combo]) => `| ${action} | \`${combo}\` |`).join("\n")}
`;
  const toc = buildToc(renderMarkdown(body, { math: true, mermaid: true }).headings);
  return { title, imageId, content: body.replace("<!-- toc -->", () => toc), svg: notebookSvg() };
}
