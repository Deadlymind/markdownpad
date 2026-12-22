import type { Metadata } from "next";
import { Suspense } from "react";
import { EditorApp } from "@/components/editor/editor-app";
import { documentCss, documentDarkCss } from "@/lib/markdown/styles";

export const metadata: Metadata = {
  title: "Editor",
  description:
    "Write Markdown with a live, scroll-synced preview. Tables, task lists, footnotes, code highlighting, maths and diagrams, with export to Markdown, HTML and PDF. Everything stays in your browser.",
  alternates: { canonical: "/editor/" },
};

export default function EditorPage() {
  return (
    <>
      {/* Styles for rendered documents. The same text is embedded in exported files. */}
      <style dangerouslySetInnerHTML={{ __html: documentCss + documentDarkCss }} />
      <h1 className="sr-only">MarkdownPad editor</h1>
      <Suspense fallback={<div className="flex h-dvh items-center justify-center text-sm text-muted-foreground">Opening your documents…</div>}>
        <EditorApp />
      </Suspense>
    </>
  );
}
