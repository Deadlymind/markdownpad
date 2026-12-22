"use client";

import { type MouseEvent, useRef, useState, useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { homeText, takeAlong } from "@/lib/home-text";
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
  const written = useSyncExternalStore(homeText.watch, homeText.get, homeText.start);
  const [html, setHtml] = useState(printed.hero);
  const first = heroText();
  const source = written ?? first;
  // Like the pages of one book, they all carry its title.
  const running = deriveTitle(source);
  const warned = useRef(false);
  const keep = (text: string) => {
    if (homeText.set(text === first ? null : text) || warned.current) return;
    warned.current = true;
    toast("This browser does not keep what you write here", { description: "Copy it before you leave the page." });
  };
  const go = (event: MouseEvent) => {
    if (takeAlong(source) || written === null) return;
    // Whoever has written something must not find the editor without it.
    event.preventDefault();
    toast.error("This browser does not hand the text over", { description: "Copy it here and paste it into the editor." });
  };

  return (
    <>
      <Room label={t("Line between the Markdown and the page")}>
        <Live leads className="hero" folio={1} running={running} source={source} html={printed.hero} label={t("Markdown source")} onChange={keep} onDrawn={setHtml}>
          <div className="live-aside hero-go">
            <div>
              <a className="btn primary" href="/editor/" onClick={go}>
                {t("Open this in the editor")}
              </a>
              {written !== null ? (
                <button type="button" className="btn quiet" onClick={() => homeText.set(null)}>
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
      <Proofs source={source} html={html} />
    </>
  );
}
