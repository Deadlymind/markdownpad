import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { DesignNote } from "@/design/DesignSwitch";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "MarkdownPad stores your documents and images in your own browser. No uploads, no accounts, no database and no tracking.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[] }[] = [
  {
    title: "The short version",
    body: [
      "MarkdownPad never receives what you write. The editor, the preview and every export run inside your own browser tab. We have no servers that process documents, no database and no user accounts.",
    ],
  },
  {
    title: "Where your documents live",
    body: [
      "Documents and the images you paste or drop into them are saved in your browser's own storage (IndexedDB) on your device, so they are still there when you come back. They are tied to this browser on this device: they do not sync anywhere, and other websites cannot read them.",
      "You can delete a document from the sidebar at any time. Clearing the site data for MarkdownPad in your browser settings removes everything at once. Images that are no longer used by any document are removed automatically.",
    ],
  },
  {
    title: "Data we collect",
    body: [
      "MarkdownPad does not collect, store or transmit your documents, their titles, your images or any personal information.",
      "The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. These logs never contain your documents.",
    ],
  },
  {
    title: "Cookies and local storage",
    body: [
      "MarkdownPad does not use tracking or advertising cookies. Your browser remembers your language, theme, editor settings and the last document you opened on this device.",
    ],
  },
  {
    title: "Content from the web inside your documents",
    body: [
      "If a document links to an image on another website, your browser fetches that image from that website in order to show it, exactly as it would on any web page. That site can see the request. Images you paste or drop in are stored locally and involve no request at all.",
      "Rendered documents are sanitised: scripts, event handlers and other active content in Markdown are removed before anything is displayed.",
    ],
  },
  {
    title: "Clipboard and files",
    body: [
      "Pasting only hands MarkdownPad what you paste. The copy buttons write to the clipboard when you press them; the clipboard is never read in the background. Files you open are read by your browser and are not changed or uploaded.",
    ],
  },
  {
    title: "Third parties",
    body: [
      "No third-party analytics, advertising or tracking scripts are loaded. The open-source libraries that render Markdown, maths, diagrams and code highlighting are bundled with the site and run locally.",
    ],
  },
  {
    title: "Changes to this policy",
    body: ["If this policy changes, the updated version will be published on this page with a new revision date."],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="font-mono text-sm text-brand-ink"># Privacy</p>
      <h1 className="mt-2 text-5xl font-medium tracking-tight">Privacy policy</h1>
      <p className="mt-3 text-sm text-muted-foreground">Last updated: December 18, 2026</p>
      <div className="mt-8 flex items-start gap-3 rounded-xl border border-brand bg-brand-soft p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-ink" />
        <p className="text-[15px]">
          <strong>Your writing stays on your device.</strong> MarkdownPad has no backend: it cannot see, store or share your
          documents.
        </p>
      </div>
      <div className="mt-10 space-y-10">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-2xl font-medium tracking-tight">{s.title}</h2>
            <div className="mt-3 space-y-3 leading-relaxed text-muted-foreground">
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
              {s.title === "Cookies and local storage" ? <DesignNote /> : null}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
