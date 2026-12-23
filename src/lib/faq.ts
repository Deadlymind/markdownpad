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
    q: "How do I move my documents to another browser?",
    a: "Open Documents and choose Download all documents. You get one ZIP file with every document as Markdown, in its folder and with its pictures inside. Open that file in MarkdownPad in the other browser, and all of them are there again. The same file, saved now and then, is also your backup. Earlier versions stay in the browser they were made in.",
  },
  {
    q: "Can I get an earlier version back?",
    a: "Yes. While you write, the editor keeps earlier versions of each document on this device: every few minutes at first, then one for each hour and later one for each day. Open Versions to compare one with the text as it is now, word by word, and restore it. Ctrl+S, or Command+S on a Mac, keeps a version at once, and one you have given a name is never thinned out.",
  },
  {
    q: "Which Markdown syntax is supported?",
    a: "CommonMark plus the GitHub-flavoured extensions: tables with column alignment, task lists, strikethrough, autolinks and fenced code blocks with syntax highlighting. Footnotes are supported too, and so is a safe subset of inline HTML such as <kbd>, <mark>, <sub>, <sup> and <details>. The data some programs put at the top of a file (front matter) is shown as a small table while you write, and left out of web pages, slides and PDFs.",
  },
  {
    q: "How do I write maths and diagrams?",
    a: "Put inline maths between single dollar signs and display maths between double dollar signs; it is typeset with KaTeX. A fenced code block marked mermaid is drawn as a diagram with Mermaid. Both come with the app rather than from another website, and both can be switched off in the settings.",
  },
  {
    q: "How do I turn a document into slides?",
    a: "Put three dashes on a line of their own wherever a new slide should start, then choose Slides. The arrow keys turn the slides and Escape leaves the full screen. Export, then Slides, saves them as one HTML file that shows itself in any browser and prints one slide to a page.",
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
    a: "The text with its formatting, the typefaces, images added from your device, formulas and diagrams, all in one file and without scripts. Images added by URL still load from their original website. The slides are the exception: their file holds a few lines of script that turn the slides.",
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
    a: "Yes. Formatted text is converted to Markdown as you paste: headings, bold and italic, links, lists, tables, code and formulas. To paste as plain text instead, use Ctrl+Shift+V, or Command+Shift+V on a Mac. The settings menu can switch the conversion off for good.",
  },
  {
    q: "Can I open my existing Markdown files?",
    a: "Yes. Drop .md, .markdown or .txt files anywhere on the editor, or choose Open a file under Documents. Each file becomes a new document. Your original file is not changed; download the document again when you want an updated copy.",
  },
  {
    q: "What keyboard shortcuts are there?",
    a: "Press ? outside the text for the whole list. The ones to know: Ctrl+B for bold, Ctrl+I for italic, Ctrl+K for a link, Ctrl+F to find, Alt+1 to Alt+5 to change the view, and / at the start of a line for everything that can be put in. In a table Tab goes to the next cell. Press Escape and then Tab to move out of the editor with the keyboard. On a Mac, use Command in place of Ctrl.",
  },
  {
    q: "Does it work offline?",
    a: "Yes. The first time you open the editor the browser keeps the whole app on your device, with maths, diagrams and code highlighting. From then on it opens, saves and exports without a connection.",
  },
];
