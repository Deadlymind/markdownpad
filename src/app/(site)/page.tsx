import { SplitExample } from "@/components/site/split-example";
import Link from "next/link";
import {
  ArrowRight,
  ClipboardPaste,
  Code2,
  Columns2,
  FileDown,
  Files,
  FolderOpen,
  ImagePlus,
  Keyboard,
  ListTree,
  Lock,
  Maximize2,
  Palette,
  Printer,
  Search,
  ShieldCheck,
  Sigma,
  Table,
  WifiOff,
  Workflow,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { faqs } from "@/lib/faq";
import { siteConfig } from "@/lib/site";

const features = [
  { icon: Columns2, title: "Live split preview", text: "Source on the left, the rendered page on the right, scrolling together. Or switch to editor only, preview only or a distraction-free view." },
  { icon: Table, title: "GitHub-flavoured Markdown", text: "Tables, task lists you can tick in the preview, strikethrough, footnotes and automatic links." },
  { icon: Code2, title: "Code highlighting", text: "Fenced code blocks are coloured for more than thirty languages, in the preview and in every export." },
  { icon: Sigma, title: "Maths", text: "Write LaTeX between dollar signs and KaTeX typesets it. Prices like $5 are left alone." },
  { icon: Workflow, title: "Diagrams", text: "Flowcharts, sequence diagrams and more from a Mermaid code block, drawn as you type." },
  { icon: Keyboard, title: "Toolbar and shortcuts", text: "Bold, links, lists, tables and headings from the keyboard. Lists continue themselves and Tab indents." },
  { icon: Search, title: "Find and replace", text: "Match case, whole words or regular expressions, with every match highlighted in the source." },
  { icon: ImagePlus, title: "Paste or drop images", text: "Screenshots are stored in your browser and embedded in the file when you export." },
  { icon: ClipboardPaste, title: "Paste rich text", text: "Copy from a web page, Word or Google Docs and it lands as clean Markdown." },
  { icon: Files, title: "Many documents", text: "A sidebar of documents with autosave, rename, duplicate, delete and search across all of them." },
  { icon: ListTree, title: "Outline and contents", text: "Jump around by heading, and generate a table of contents that updates with one click." },
  { icon: Palette, title: "Preview themes", text: "GitHub, Serif and Compact looks, in light and dark. Exports use the theme you picked." },
];

const exports = [
  { icon: FileDown, title: "Markdown", text: "A .md file with your images embedded, readable anywhere." },
  { icon: Code2, title: "Standalone HTML", text: "One styled file with no scripts and nothing loaded from the internet." },
  { icon: Printer, title: "PDF", text: "A clean print layout with page numbers and none of the editor around it." },
  { icon: ClipboardPaste, title: "Rich text", text: "Copy and paste into an email or a document with the formatting intact." },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: siteConfig.name,
  applicationCategory: "ProductivityApplication",
  operatingSystem: "Any (web browser)",
  description: siteConfig.description,
  url: siteConfig.url,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: features.map((f) => f.title),
};

const brandButton = "h-11 bg-brand px-5 text-base text-brand-foreground hover:bg-brand/85";


export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      {/* Hero */}
      <section className="relative overflow-hidden border-b">
        <div className="bg-ruled pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
        <div className="relative mx-auto max-w-6xl px-4 pt-16 pb-14 sm:px-6 lg:pt-24">
          <div className="max-w-3xl space-y-7">
            <div className="inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">
              <ShieldCheck className="size-3.5 text-brand-ink" /> Free · No sign-up · Stays on your device
            </div>
            <h1 className="text-5xl leading-[1.02] font-medium tracking-tight text-balance sm:text-6xl lg:text-7xl">
              Write Markdown. <em className="highlighter">See it finished</em> as you type.
            </h1>
            <p className="max-w-2xl text-lg text-pretty text-muted-foreground">
              MarkdownPad is a Markdown editor with a live preview that runs entirely in your browser. Tables, task lists,
              footnotes, code, maths and diagrams, then export to HTML or PDF. Nothing you write is uploaded.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className={brandButton}>
                <Link href="/editor/">
                  Start writing <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 bg-background px-5 text-base">
                <Link href="/editor/?sample=1">See the sample document</Link>
              </Button>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <Lock className="size-4" /> No uploads, no account
              </li>
              <li className="flex items-center gap-1.5">
                <WifiOff className="size-4" /> Works offline once loaded
              </li>
              <li className="flex items-center gap-1.5">
                <FolderOpen className="size-4" /> Opens your .md files
              </li>
            </ul>
          </div>

          <SplitExample />
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-16">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <p className="font-mono text-sm text-brand-ink">## Features</p>
          <h2 className="mt-2 max-w-2xl text-4xl font-medium tracking-tight sm:text-5xl">Everything a Markdown editor should do, and no account to do it</h2>
          <div className="mt-12 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="flex gap-4">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-paper">
                  <f.icon className="size-4.5" />
                </div>
                <div>
                  <h3 className="font-sans text-base font-semibold">{f.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Export */}
      <section className="border-y bg-paper">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.3fr] lg:items-center">
          <div>
            <p className="font-mono text-sm text-brand-ink">## Export</p>
            <h2 className="mt-2 text-4xl font-medium tracking-tight sm:text-5xl">Take your writing wherever it needs to go</h2>
            <p className="mt-4 text-muted-foreground">
              Every export is produced on your device and stands on its own: images, maths and diagrams are embedded, so the
              file looks the same on someone else&apos;s computer.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {exports.map((e) => (
              <div key={e.title} className="rounded-xl border bg-card p-5">
                <e.icon className="size-5 text-brand-ink" />
                <h3 className="mt-3 font-sans text-base font-semibold">{e.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{e.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Privacy and focus */}
      <section>
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-20 sm:px-6 md:grid-cols-2">
          <div className="rounded-xl border p-7">
            <Lock className="size-6" />
            <h2 className="mt-4 text-3xl font-medium tracking-tight">Private by construction</h2>
            <p className="mt-3 text-muted-foreground">
              There is no server behind MarkdownPad to send your documents to. They are saved in your browser as you type, and
              Markdown from anywhere else is sanitised before it is shown, so a pasted <code className="rounded bg-muted px-1 font-mono text-[13px]">&lt;script&gt;</code> never runs.
            </p>
            <Link href="/privacy/" className="mt-4 inline-flex items-center gap-1 text-sm font-medium underline decoration-brand decoration-2 underline-offset-4 hover:decoration-foreground">
              Read the privacy policy <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="rounded-xl border p-7">
            <Maximize2 className="size-6" />
            <h2 className="mt-4 text-3xl font-medium tracking-tight">Just the page, when you want it</h2>
            <p className="mt-3 text-muted-foreground">
              Distraction-free mode hides the toolbar, the sidebar and the preview and leaves a single column of text. Word
              count, character count and reading time stay quietly at the bottom.
            </p>
            <Link href="/editor/" className="mt-4 inline-flex items-center gap-1 text-sm font-medium underline decoration-brand decoration-2 underline-offset-4 hover:decoration-foreground">
              Open the editor <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* FAQ teaser */}
      <section className="border-t">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <p className="font-mono text-sm text-brand-ink">## Questions</p>
          <h2 className="mt-2 text-4xl font-medium tracking-tight sm:text-5xl">Good to know</h2>
          <dl className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {faqs.slice(0, 4).map((f) => (
              <div key={f.q}>
                <dt className="font-semibold">{f.q}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</dd>
              </div>
            ))}
          </dl>
          <Link href="/faq/" className="mt-8 inline-flex items-center gap-1 text-sm font-medium underline decoration-brand decoration-2 underline-offset-4 hover:decoration-foreground">
            All questions and answers <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </section>

      {/* Call to action */}
      <section className="border-t bg-brand text-brand-foreground">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-4xl font-medium tracking-tight sm:text-5xl">A blank page is one click away.</h2>
            <p className="mt-2 text-brand-foreground/80">No sign-up, no install. Your first document is saved as soon as you type.</p>
          </div>
          <Button asChild size="lg" className="h-11 bg-brand-foreground px-5 text-base text-brand hover:bg-brand-foreground/85">
            <Link href="/editor/">
              Start writing <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
