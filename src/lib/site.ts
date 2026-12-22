export const siteConfig = {
  name: "MarkdownPad",
  tagline: "Free online Markdown editor with live preview",
  description:
    "Write Markdown with a live preview in your browser, for free. GitHub-flavoured tables, task lists, footnotes, code highlighting, maths and diagrams. Export to Markdown, HTML or PDF, or copy as rich text. No sign-up, and your documents never leave your device.",
  /** Set NEXT_PUBLIC_SITE_URL at build time to the address the site is published at. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  source: "https://github.com/Deadlymind/markdownpad",
  keywords: [
    "markdown editor",
    "online markdown editor",
    "markdown live preview",
    "markdown to html",
    "markdown to pdf",
    "markdown slides",
    "github flavored markdown editor",
    "markdown table editor",
    "free markdown editor",
    "markdown notepad",
    "html to markdown",
  ],
};

/** The pages in the header and in the command palette. */
export const pages = [
  { href: "/editor/", title: "Editor" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
] as const;
