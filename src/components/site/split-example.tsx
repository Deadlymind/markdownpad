"use client";

import { Fragment } from "react";
import { rtl, t } from "@/i18n";
import { useLocale } from "@/use-locale";

/** One line of the source pane in the hero illustration. */
function Src({ children, dim }: { children?: React.ReactNode; dim?: boolean }) {
  return <div className={dim ? "text-muted-foreground" : undefined}>{children ?? "\u00a0"}</div>;
}

function Syn({ children }: { children: React.ReactNode }) {
  return <span className="text-brand-ink">{children}</span>;
}

function Release({ source = false }: { source?: boolean }) {
  const parts = t("Version {version} ships {today}.").split(/(\{version\}|\{today\})/);
  return parts.map((part, index) => {
    if (part === "{version}") {
      return source ? <Fragment key={index}><Syn>**</Syn>2.4<Syn>**</Syn></Fragment> : <strong key={index}>2.4</strong>;
    }
    if (part === "{today}") {
      return source ? <Fragment key={index}><Syn>*</Syn>{t("today")}<Syn>*</Syn></Fragment> : <em key={index}>{t("today")}</em>;
    }
    return part;
  });
}

export function SplitExample() {
  const lang = useLocale();
  return (
    <div lang={lang} translate="no" className="mt-14 overflow-hidden rounded-xl border bg-card shadow-2xl shadow-black/10 dark:shadow-black/50" role="img" aria-label={t("The editor: Markdown source on the left and the rendered document on the right")}>
      <div className="flex items-center gap-2 border-b bg-muted/60 px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-foreground/15" />
        <span className="size-2.5 rounded-full bg-foreground/15" />
        <span className="size-2.5 rounded-full bg-foreground/15" />
        <span className="ms-3 font-mono text-xs text-muted-foreground">{t("release-notes.md")}</span>
        <span className="ms-auto rounded-md bg-brand px-2 py-0.5 text-[11px] font-medium text-brand-foreground">{t("Export")}</span>
      </div>
      <div className="grid md:grid-cols-2">
        <div dir={rtl() ? "rtl" : "ltr"} className="min-w-0 break-words space-y-0 border-b bg-paper p-5 font-mono text-[12.5px] leading-[1.75] md:border-e md:border-b-0" aria-hidden="true">
          <Src>
            <Syn>#</Syn> {t("Release notes")}
          </Src>
          <Src />
          <Src>
            <Release source />
          </Src>
          <Src />
          <Src>
            <Syn>- [x]</Syn> {t("Faster search")}
          </Src>
          <Src>
            <Syn>- [x]</Syn> {t("Dark mode")}
          </Src>
          <Src>
            <Syn>- [ ]</Syn> {t("Offline sync")}
          </Src>
          <Src />
          <Src dim>| {t("Plan")} | {t("Seats")} | {t("Price")} |</Src>
          <Src dim>| :--- | ----: | ----: |</Src>
          <Src dim>| {t("Team")} |    10 |   $40 |</Src>
          <Src dim>| {t("Org")}  |   100 |  $300 |</Src>
          <Src />
          <Src>
            {t("Area:")} <bdi dir="ltr"><Syn>$</Syn>A = \pi r^2<Syn>$</Syn></bdi>
          </Src>
        </div>
        <div dir={rtl() ? "rtl" : "ltr"} className="min-w-0 overflow-x-auto p-4 text-[15px] leading-relaxed sm:p-6" aria-hidden="true">
          <div className="border-b pb-2 font-sans text-2xl font-semibold">{t("Release notes")}</div>
          <p className="mt-3">
            <Release />
          </p>
          <ul className="mt-3 space-y-1">
            {[
              ["Faster search", true],
              ["Dark mode", true],
              ["Offline sync", false],
            ].map(([label, done]) => (
              <li key={String(label)} className="flex items-center gap-2">
                <span className={`flex size-4 items-center justify-center rounded-[4px] border text-[11px] leading-none ${done ? "border-brand bg-brand text-brand-foreground" : "border-foreground/30"}`}>{done ? "✓" : ""}</span>
                {t(String(label))}
              </li>
            ))}
          </ul>
          <table className="mt-4 max-w-full border-collapse text-xs break-words sm:text-sm">
            <thead>
              <tr>
                <th className="border bg-muted/60 px-1.5 py-1.5 sm:px-3 text-start font-semibold">{t("Plan")}</th>
                <th className="border bg-muted/60 px-1.5 py-1.5 sm:px-3 text-end font-semibold">{t("Seats")}</th>
                <th className="border bg-muted/60 px-1.5 py-1.5 sm:px-3 text-end font-semibold">{t("Price")}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border px-1.5 py-1.5 sm:px-3">{t("Team")}</td>
                <td className="tabular border px-1.5 py-1.5 sm:px-3 text-end">10</td>
                <td className="tabular border px-1.5 py-1.5 sm:px-3 text-end">$40</td>
              </tr>
              <tr>
                <td className="border px-1.5 py-1.5 sm:px-3">{t("Org")}</td>
                <td className="tabular border px-1.5 py-1.5 sm:px-3 text-end">100</td>
                <td className="tabular border px-1.5 py-1.5 sm:px-3 text-end">$300</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-4">
            {t("Area:")}{" "}
            <span dir="ltr" className="font-heading text-lg italic">
              A = πr<sup>2</sup>
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
