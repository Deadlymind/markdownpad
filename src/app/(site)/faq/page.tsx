import type { Metadata } from "next";
import Link from "next/link";
import { faqs } from "@/lib/faq";

export const metadata: Metadata = {
  title: "FAQ",
  description:
    "Answers about MarkdownPad, the free in-browser Markdown editor: where documents are stored, supported syntax, maths and diagrams, PDF and HTML export, images, pasting rich text and safety.",
  alternates: { canonical: "/faq/" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
};

export default function FaqPage() {
  return (
    <div className="folio">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <header className="folio-row folio-head">
        <p className="folio-typed" aria-hidden="true">
          FAQ
        </p>
        <div>
          <h1>Frequently asked questions</h1>
          <p>How MarkdownPad stores, renders and exports your writing.</p>
        </div>
      </header>
      {faqs.map(({ q, a }) => (
        <section key={q} className="folio-row">
          <h2>{q}</h2>
          <div className="folio-text">
            <p>{a}</p>
          </div>
        </section>
      ))}
      <section className="folio-row">
        <h2>Rather see it than read about it?</h2>
        <div className="folio-text">
          <p>The sample document shows every feature in one page.</p>
          <Link href="/editor/?sample=1" className="btn primary">
            Open the sample
          </Link>
        </div>
      </section>
    </div>
  );
}
