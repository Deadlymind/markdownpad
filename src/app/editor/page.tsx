import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Editor",
  description:
    "Write Markdown with a live, scroll-synced preview. Tables, task lists, footnotes, code highlighting, maths and diagrams, with export to Markdown, HTML and PDF. Everything stays in your browser.",
  alternates: { canonical: "/editor/" },
};

export default function EditorPage() {
  return (
    <main id="content">
      <h1 className="unseen">MarkdownPad editor</h1>
    </main>
  );
}
