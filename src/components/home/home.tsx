"use client";

import { useState } from "react";
import { t } from "@/i18n";
import { leaveText } from "@/lib/handover";
import { deriveTitle } from "@/lib/title";
import { useLocale } from "@/use-locale";
import { codeText, diagramText, formulaText, heroText } from "./documents";
import { Drafts } from "./drafts";
import { Live } from "./live";
import type { Printed } from "./print";
import { Proofs } from "./proofs";
import { Room } from "./room";

export function Home({ printed }: { printed: Printed }) {
  useLocale();
  // What the visitor has made of the first document; null while it is still ours.
  const [written, setWritten] = useState<{ source: string; html: string } | null>(null);
  const [round, setRound] = useState(0);
  const first = heroText();
  const source = written?.source ?? first;
  // Like the pages of one book, they all carry its title.
  const running = deriveTitle(source);

  return (
    <>
      <Room label={t("Line between the Markdown and the page")}>
        <Live leads className="hero" folio={1} running={running} source={first} html={printed.hero} label={t("Markdown source")} round={round} onChange={(text, html) => setWritten({ source: text, html })}>
          <div className="live-aside hero-go">
            <div>
              <a className="btn primary" href="/editor/" onClick={() => leaveText(source)}>
                {t("Open this in the editor")}
              </a>
              {written ? (
                <button
                  type="button"
                  className="btn quiet"
                  onClick={() => {
                    setWritten(null);
                    setRound((count) => count + 1);
                  }}
                >
                  {t("Put the first text back")}
                </button>
              ) : null}
            </div>
          </div>
        </Live>
        <Live className="demo formula" folio={2} running={running} source={formulaText()} html={printed.formula} label={t("Markdown source of the formula")} />
        <Live className="demo diagram wide" folio={3} running={running} source={diagramText("LR")} html={printed.wide} label={t("Markdown source of the diagram")} />
        <Live className="demo diagram tall" folio={3} running={running} source={diagramText("TD")} html={printed.tall} label={t("Markdown source of the diagram")} />
        <Live className="demo program" folio={4} running={running} source={codeText(printed.languages)} html={printed.code} label={t("Markdown source of the code")} />
      </Room>
      <Drafts />
      <Proofs source={source} html={written?.html ?? printed.hero} />
    </>
  );
}
