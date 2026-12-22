"use client";

import { Clipboard, Download, FileText, Presentation, Printer } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { copyRich } from "@/lib/clipboard";
import { directionOf } from "@/lib/direction";
import { deriveTitle } from "@/lib/title";
import { useLocale } from "@/use-locale";

type Way = "print" | "slides" | "html" | "rich" | "markdown";

/** The page once more, as something to look at: no headings for the outline, nothing to click. */
const asPicture = (html: string) =>
  html
    .replace(/<h1\b/g, '<p class="md-h1"')
    .replace(/<\/h1>/g, "</p>")
    // A drawing finds its own styles by its id.
    .replace(/<svg\b[\s\S]*?<\/svg>|\s(?:id|data-line|aria-label)="[^"]*"/g, (part) => (part.startsWith("<svg") ? part : ""));

type SheetProps = { html: string; dir: "ltr" | "rtl"; look?: string; cover?: boolean };

function Sheet({ html, dir, look = "md-theme-serif", cover = false }: SheetProps) {
  return <div dir={dir} className={`md-body md-light ${look} ${cover ? "md-cover" : ""}`} data-user-content="" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** What the visitor wrote at the top of the page, as the four things it can leave as. */
export function Proofs({ source, html }: { source: string; html: string }) {
  useLocale();
  const [busy, setBusy] = useState<Way | null>(null);
  const picture = useMemo(() => asPicture(html), [html]);
  const dir = directionOf(source);
  const slides = useMemo(() => picture.split(/<hr\b[^>]*>/).filter((part) => part.trim()), [picture]);

  const leave = async (way: Way) => {
    if (busy) return;
    setBusy(way);
    const title = deriveTitle(source);
    const options = { theme: "serif", math: true, mermaid: true, images: null } as const;
    try {
      if (way === "markdown") {
        save(new Blob([source], { type: "text/markdown" }), fileName(title, "md"), { next: [] });
        return;
      }
      const loading = import("@/lib/markdown/export");
      if (way === "rich") {
        await copyRich(loading.then(({ richText }) => richText(source, options)));
        toast.success("Copied as rich text", { id: "copied", description: t("Paste it into an email or a document.") });
        return;
      }
      const tools = await loading;
      if (way === "print") await tools.printHtml(await tools.standaloneHtml(title, source, options), title);
      else if (way === "slides") save(new Blob([await tools.slidesHtml(title, source, options)], { type: "text/html" }), fileName(title, "slides.html"), { next: [] });
      else save(new Blob([await tools.standaloneHtml(title, source, options)], { type: "text/html" }), fileName(title, "html"), { next: [] });
    } catch {
      toast.error(t("That did not work"), { description: t("Check your connection and try again. Your text is still here.") });
    } finally {
      setBusy(null);
    }
  };

  const button = (way: Way, label: string, icon: ReactNode) => (
    <button type="button" className="btn" onClick={() => void leave(way)} aria-busy={busy === way}>
      {icon}
      {label}
    </button>
  );

  return (
    <section className="proofs" aria-labelledby="proofs-title">
      <header>
        <h2 id="proofs-title">{t("One text, four ways to hand it over")}</h2>
        <p>{t("These are proofs of the page at the top, as it reads right now. Change a word up there and it changes here.")}</p>
      </header>

      <article className="proof proof-paper">
        <div className="proof-frame" aria-hidden="true" inert>
          <div className="proof-sheet">
            <Sheet html={picture} dir={dir} />
            <span className="proof-folio">1</span>
          </div>
        </div>
        <h3>{t("On paper")}</h3>
        <p>{t("Laid out for A4 or Letter, with page numbers and no cut-off tables. Your browser saves the same thing as a PDF.")}</p>
        {button("print", t("Print or save as PDF"), <Printer size={18} aria-hidden="true" />)}
      </article>

      <article className="proof proof-slides">
        <div className="proof-pair" aria-hidden="true" inert>
          {slides.slice(0, 2).map((slide, index) => (
            <div key={index} className="proof-frame">
              <div className="proof-sheet md-stage">
                <Sheet html={slide} dir={dir} cover={index === 0} />
              </div>
            </div>
          ))}
        </div>
        <h3>{t("On a wall")}</h3>
        <p>{t("Three dashes on a line of their own start the next slide. Show them full screen from the editor, or take one file that runs in any browser.")}</p>
        {button("slides", t("Download slides"), <Presentation size={18} aria-hidden="true" />)}
      </article>

      <article className="proof proof-web">
        <div className="proof-frame" aria-hidden="true" inert>
          <div className="proof-sheet">
            <Sheet html={picture} dir={dir} />
          </div>
        </div>
        <h3>{t("On the web")}</h3>
        <p>{t("One HTML file with typefaces, pictures, formulas and diagrams inside, and no scripts.")}</p>
        {button("html", t("Download HTML"), <Download size={18} aria-hidden="true" />)}
      </article>

      <article className="proof proof-message">
        <div className="proof-frame" aria-hidden="true" inert>
          <div className="proof-sheet">
            <Sheet html={picture} dir={dir} look="md-theme-github" />
          </div>
        </div>
        <h3>{t("In a message")}</h3>
        <p>{t("Headings, lists and tables arrive in your email or word processor as headings, lists and tables.")}</p>
        {button("rich", t("Copy as rich text"), <Clipboard size={18} aria-hidden="true" />)}
      </article>

      <p className="proofs-plain">
        {t("And the text itself stays what it was, a plain file that every editor can open.")} {button("markdown", t("Download Markdown"), <FileText size={18} aria-hidden="true" />)}
      </p>
    </section>
  );
}
