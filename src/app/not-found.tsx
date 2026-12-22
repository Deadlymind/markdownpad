import type { Metadata } from "next";
import Link from "next/link";
import { LanguageMenu } from "./language";

export const metadata: Metadata = {
  title: { absolute: "Page not found · MarkdownPad" },
  robots: { index: false },
};

export default function NotFound() {
  return (
    <main id="content" className="folio lost">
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
          <div className="ld-missing">
            <LanguageMenu />
          </div>
        </div>
      </header>
    </main>
  );
}
