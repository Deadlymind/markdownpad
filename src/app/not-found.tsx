import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/site/footer";
import { LateHeader } from "@/components/site/late-header";

export const metadata: Metadata = {
  title: { absolute: "Page not found · MarkdownPad" },
  robots: { index: false },
};

export default function NotFound() {
  return (
    <>
      <LateHeader />
      <main id="content" className="folio">
        <header className="folio-row folio-head">
          <p className="folio-typed" aria-hidden="true">
            404
          </p>
          <div>
            <h1>This page could not be found</h1>
            <p>The link may be broken, or the page may have moved.</p>
            <p className="lost-ways">
              <Link href="/editor/" className="btn primary">
                Open the editor
              </Link>
              <Link href="/" className="btn">
                Home
              </Link>
            </p>
          </div>
        </header>
      </main>
      <Footer />
    </>
  );
}
