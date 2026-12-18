export const faqs: { q: string; a: string }[] = [
  {
    q: "Is MarkdownPad really free?",
    a: "Yes. MarkdownPad is free to use with no account, no watermark on exports, no document limit and no ads. There are no paid tiers.",
  },
  {
    q: "Where are my documents stored?",
    a: "In your own browser, on your own device. Documents are saved automatically to the browser's built-in storage (IndexedDB) as you type. Nothing is sent to a server, so there is nothing to sign in to. The other side of that is that documents do not sync between devices or browsers, and clearing your browser's site data removes them. Export anything you want to keep elsewhere.",
  },
  {
    q: "Which Markdown syntax is supported?",
    a: "CommonMark plus the GitHub-flavoured extensions: tables with column alignment, task lists, strikethrough, autolinks and fenced code blocks with syntax highlighting. Footnotes are supported too, and so is a safe subset of inline HTML such as <kbd>, <mark>, <sub>, <sup> and <details>.",
  },
  {
    q: "How do I write maths and diagrams?",
    a: "Put inline maths between single dollar signs and display maths between double dollar signs; it is typeset with KaTeX. A fenced code block marked mermaid is drawn as a diagram with Mermaid. Both libraries are only downloaded when a document actually uses them, and both can be switched off in the settings menu.",
  },
  {
    q: "Can pasted Markdown run scripts in my browser?",
    a: "No. Every document is sanitised before it is shown, exported or copied. Script tags, event handler attributes such as onerror, javascript: links, forms and inline styles are removed, so Markdown from an untrusted source cannot run code or imitate the page around it.",
  },
  {
    q: "How do I export to PDF?",
    a: "Choose Export, then PDF or print. Your browser's print dialog opens with only the document in it, laid out for paper with page numbers. Pick \"Save as PDF\" as the printer. If your browser adds its own header and footer with the date and page address, switch off \"Headers and footers\" in the print dialog.",
  },
  {
    q: "What is in the exported HTML file?",
    a: "A single standalone file: the rendered document with its styles included, images embedded, maths as MathML and diagrams as inline SVG. It has no scripts and loads nothing from the internet, so you can email it, host it or open it offline.",
  },
  {
    q: "What does \"copy as rich text\" do?",
    a: "It copies the formatted document, so that pasting into an email, Google Docs or Word keeps headings, bold text, lists, links, tables and code blocks. \"Copy HTML source\" copies the HTML markup itself, for pasting into a CMS or a template.",
  },
  {
    q: "How do images work?",
    a: "Paste a screenshot, drop an image file onto the editor or use the image button. The picture is stored in your browser and referenced from the Markdown with a short attachment link. When you export, the image data is embedded in the file, so the export still works on another computer. You can also link to images on the web in the usual way.",
  },
  {
    q: "Can I paste from Word, Google Docs or a web page?",
    a: "Yes. Formatted text is converted to Markdown as you paste: headings, bold and italic, links, lists, tables and code. To paste as plain text instead, use Ctrl+Shift+V, or switch the conversion off in the settings menu.",
  },
  {
    q: "Can I open my existing Markdown files?",
    a: "Yes. Drop .md, .markdown or .txt files anywhere on the editor, or use the Open button in the sidebar. Each file becomes a new document. Your original file is not changed; download the document again when you want an updated copy.",
  },
  {
    q: "What keyboard shortcuts are there?",
    a: "Ctrl+B for bold, Ctrl+I for italic, Ctrl+K for a link, Ctrl+E for inline code, Ctrl+Alt+1 to 6 for headings, Ctrl+F to find and Ctrl+H to replace. Alt+1 to Alt+4 switch between the editor, split, preview and distraction-free views. Tab indents; press Escape and then Tab to move out of the editor with the keyboard. On a Mac, use Command in place of Ctrl.",
  },
  {
    q: "Does it work offline?",
    a: "Once the editor has loaded you can keep writing, previewing and exporting without a connection. Maths, diagrams and code highlighting need to have been used once while online so the browser has those parts cached.",
  },
];
