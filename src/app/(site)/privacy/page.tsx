import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ClearWork } from "@/components/site/clear-work";
import { DesignNote } from "@/design/DesignSwitch";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "MarkdownPad stores your documents and images in your own browser. No uploads, no accounts, no database and no tracking.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[]; control?: ReactNode }[] = [
  {
    title: "The short version",
    body: ["MarkdownPad never receives what you write. The editor, the preview and every export run inside your own browser tab. We have no servers that process documents, no database and no user accounts."],
  },
  {
    title: "Where your documents live",
    body: [
      "Documents, their earlier versions and the images you paste or drop into them are saved in your browser's own storage (IndexedDB) on your device, so they are still there when you come back. They are tied to this browser on this device: they do not sync anywhere, and other websites cannot read them. Both designs of MarkdownPad open the same documents.",
      "You can delete a document from the list of documents at any time; its earlier versions go with it. Images that no document and no earlier version uses any more are removed automatically. To remove everything at once, use the button below, or clear the site data for MarkdownPad in your browser settings.",
    ],
    control: <ClearWork />,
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
      "MarkdownPad does not use tracking or advertising cookies. In its local storage your browser remembers your language, theme, editor settings, the last document you opened and what you have written on the home page. If a page closes before your last words are stored with the document, they wait there until the next visit.",
    ],
    control: <DesignNote />,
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
    body: ["Pasting only hands MarkdownPad what you paste. The copy buttons write to the clipboard when you press them; the clipboard is never read in the background. Files you open are read by your browser and are not changed or uploaded."],
  },
  {
    title: "Other Loadout apps",
    body: ["When you send a document to another Loadout app, it goes from this tab to that one, inside your browser. No server is involved."],
  },
  {
    title: "Third parties",
    body: ["No third-party analytics, advertising or tracking scripts are loaded. The open-source libraries that render Markdown, maths, diagrams and code highlighting are bundled with the site and run locally."],
  },
  {
    title: "Changes to this policy",
    body: ["If this policy changes, the updated version will be published on this page with a new revision date."],
  },
];

export default function PrivacyPage() {
  return (
    <div className="folio">
      <header className="folio-row folio-head">
        <p className="folio-typed" aria-hidden="true">
          Privacy
        </p>
        <div>
          <h1>Your writing stays on your device.</h1>
          <p>MarkdownPad has no backend: it cannot see, store or share your documents.</p>
        </div>
      </header>
      {sections.map(({ title, body, control }) => (
        <section key={title} className="folio-row">
          <h2>{title}</h2>
          <div className="folio-text">
            {body.map((text) => (
              <p key={text}>{text}</p>
            ))}
            {control}
          </div>
        </section>
      ))}
      <p className="folio-row folio-note">
        <span />
        <span>Last updated: December 23, 2026</span>
      </p>
    </div>
  );
}
