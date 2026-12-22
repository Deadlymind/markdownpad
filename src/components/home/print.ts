import common from "highlight.js/lib/common";
import katex from "katex";
import { loadHighlighter, renderMarkdown } from "@/lib/markdown/engine";
import { codeText, diagramText, formulaText, heroText } from "./documents";

/** Sets the documents of the home page while the site is built, with the same engine the editor uses. */

const plain = (text: string) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

function print(source: string): string {
  return renderMarkdown(source, { math: true, mermaid: true }).html.replace(
    /<div class="md-math md-math-block"([^>]*)>([\s\S]*?)<\/div>/g,
    (_all, attributes: string, formula: string) => `<div class="md-math md-math-block"${attributes} data-rendered="true">${katex.renderToString(plain(formula), { displayMode: true, output: "htmlAndMathml" })}</div>`,
  );
}

export async function printed() {
  await loadHighlighter();
  const languages = common.listLanguages().length;
  return { languages, hero: print(heroText()), formula: print(formulaText()), wide: print(diagramText("LR")), tall: print(diagramText("TD")), code: print(codeText(languages)) };
}

export type Printed = Awaited<ReturnType<typeof printed>>;
