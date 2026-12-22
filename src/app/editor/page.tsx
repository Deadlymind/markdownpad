import "katex/dist/katex.min.css";
import "@/components/editor/editor.css";
import type { Metadata, Viewport } from "next";
import { Workspace } from "@/components/editor/workspace";
import { documentCss, documentDarkCss, slideCss } from "@/lib/markdown/styles";
import { slanted } from "../slanted";

export const metadata: Metadata = {
  title: "Editor",
  description:
    "Write Markdown with the finished page beside it. Tables, task lists, footnotes, code, maths and diagrams, earlier versions to compare and restore, slides, and export to Markdown, HTML and PDF. Everything stays in your browser.",
  alternates: { canonical: "/editor/" },
};

/** The keyboard of a phone makes the desk smaller instead of covering it. */
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function EditorPage() {
  return (
    <div className={slanted.variable}>
      {/* The same stylesheet that is written into exported files. */}
      <style dangerouslySetInnerHTML={{ __html: documentCss + documentDarkCss + slideCss }} />
      <Workspace />
    </div>
  );
}
