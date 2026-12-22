import Link from "next/link";
import { Mark } from "./mark";

export function Footer() {
  return (
    <footer className="site-footer">
      <p className="brand">
        <Mark />
        <span translate="no">MarkdownPad</span>
      </p>
      <p>Free, private, and stored only in your browser.</p>
      <nav aria-label="Footer">
        <Link href="/editor/">Editor</Link>
        <Link href="/faq/">FAQ</Link>
        <Link href="/privacy/">Privacy</Link>
        <a href="https://github.com/Deadlymind/markdownpad">Source on GitHub</a>
        <a href="https://deadlymind.com/loadout">More free tools</a>
      </nav>
    </footer>
  );
}
