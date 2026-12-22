import { locale, t } from "@/i18n";
import type { ImageStore } from "@/lib/storage/images";
import { ATTACHMENT_SCHEME } from "@/lib/storage/images";

/**
 * Work done on a document after it has been sanitised: local images are pointed at their stored
 * data, maths is typeset with KaTeX and diagrams are drawn with Mermaid. KaTeX and Mermaid are
 * only downloaded the first time a document needs them.
 */

export type EnhanceOptions = {
  images: ImageStore;
  /** `object` uses blob URLs (the live preview); `data` inlines the bytes (exports). */
  imageMode: "object" | "data";
  /** HTML output needs the KaTeX stylesheet; MathML is self-contained and is used for exports. */
  mathOutput: "htmlAndMathml" | "mathml";
  mermaidTheme: "default" | "dark";
  /** Whether task-list checkboxes can be ticked. */
  interactive: boolean;
};

type Katex = typeof import("katex").default;
type Mermaid = typeof import("mermaid").default;

let katex: Katex | null = null;
let katexLoading: Promise<Katex> | null = null;
const mathCache = new Map<string, string>();

let mermaidLoading: Promise<Mermaid> | null = null;
let mermaidTheme: string | null = null;
let mermaidQueue: Promise<unknown> = Promise.resolve();
let mermaidCounter = 0;
type Diagram = { svg: string } | { error: string };
const diagramCache = new Map<string, Diagram>();
/** The last drawing shown in each diagram position, kept on screen while a new one is prepared. */
const lastDiagrams = new WeakMap<HTMLElement, string[]>();

function loadKatex(): Promise<Katex> {
  katexLoading ??= import("katex").then((mod) => {
    katex = mod.default;
    return mod.default;
  });
  return katexLoading;
}

function loadMermaid(): Promise<Mermaid> {
  mermaidLoading ??= import("mermaid").then((mod) => mod.default);
  return mermaidLoading;
}

function formulaError(message: string): string {
  const label = t("Could not typeset this formula");
  if (locale() === "en") return message ? label + " — " + message : label;
  const position = /at position (\d+)/i.exec(message)?.[1];
  const command = /undefined control sequence:\s*(\\[a-zA-Z]+)/i.exec(message)?.[1];
  if (command) return t("Unknown command {command}", { command });
  if (position) return label + " — " + t("Check the syntax at position {position}.", { position: Number(position).toLocaleString(locale()) });
  return label;
}

function typeset(engine: Katex, tex: string, display: boolean, output: EnhanceOptions["mathOutput"]): string {
  const key = `${locale()}|${output}|${display ? "d" : "i"}|${tex}`;
  let html = mathCache.get(key);
  if (html === undefined) {
    try {
      html = engine.renderToString(tex, { displayMode: display, output, throwOnError: false, strict: "ignore", trust: false, maxExpand: 1000 });
    } catch (error) {
      const message = formulaError(error instanceof Error ? error.message : "");
      html = `<span class="md-math-error" title="${message.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")}">${tex.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span>`;
    }
    if (mathCache.size > 2000) mathCache.clear();
    mathCache.set(key, html);
  }
  return html;
}

function applyMath(engine: Katex, el: HTMLElement, output: EnhanceOptions["mathOutput"]) {
  const tex = el.textContent ?? "";
  el.innerHTML = typeset(engine, tex, el.classList.contains("md-math-block"), output);
  const error = el.querySelector<HTMLElement>(".katex-error[title]");
  if (error && locale() !== "en") error.title = formulaError(error.title);
  el.dataset.rendered = "true";
}

async function drawDiagram(code: string, theme: EnhanceOptions["mermaidTheme"]): Promise<Diagram> {
  const key = `${theme}|${code}`;
  const cached = diagramCache.get(key);
  if (cached) return cached;
  // Mermaid keeps global configuration, so diagrams are drawn one at a time.
  const job = mermaidQueue.then(async (): Promise<Diagram> => {
    const again = diagramCache.get(key);
    if (again) return again;
    let result: Diagram;
    try {
      const mermaid = await loadMermaid();
      if (mermaidTheme !== theme) {
        mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme });
        mermaidTheme = theme;
      }
      const { svg } = await mermaid.render(`md-mermaid-${++mermaidCounter}`, code);
      result = { svg };
    } catch (error) {
      result = { error: error instanceof Error ? error.message : "Could not draw this diagram" };
      // Mermaid can leave a temporary element behind when a diagram fails.
      document.getElementById(`dmd-mermaid-${mermaidCounter}`)?.remove();
    }
    if (diagramCache.size > 200) diagramCache.clear();
    diagramCache.set(key, result);
    return result;
  });
  mermaidQueue = job.catch(() => undefined);
  return job;
}

function showDiagram(el: HTMLElement, code: string, diagram: Diagram) {
  el.classList.remove("md-pending");
  el.dataset.rendered = "true";
  if ("svg" in diagram) {
    el.innerHTML = diagram.svg;
    return;
  }
  el.replaceChildren();
  const note = document.createElement("p");
  note.className = "md-diagram-error";
  const first = diagram.error.split("\n")[0];
  const line = /(?:parse|lexical|syntax) error on line (\d+)/i.exec(first)?.[1];
  let detail = first;
  if (locale() !== "en") {
    if (line) detail = t("Parse error on line {line}", { line: Number(line).toLocaleString(locale()) });
    else if (/no diagram type|unknown diagram/i.test(first)) detail = t("Check the diagram type on the first line.");
    else detail = t("Could not draw this diagram");
  }
  note.textContent = `${t("Diagram error:")} ${detail}`;
  const pre = document.createElement("pre");
  const inner = document.createElement("code");
  inner.textContent = code;
  pre.append(inner);
  el.append(note, pre);
}

function attachmentId(img: HTMLImageElement): string | null {
  const src = img.getAttribute("src") ?? "";
  return src.startsWith(ATTACHMENT_SCHEME) ? src.slice(ATTACHMENT_SCHEME.length) : null;
}

function markMissing(img: HTMLImageElement) {
  img.removeAttribute("src");
  img.classList.add("md-missing-image");
  img.alt = `${t("Missing image")}${img.alt ? `: ${img.alt}` : ""}`;
}

/**
 * Enhances `root` in place. Everything already cached is applied before this function first
 * yields, so a re-render of an unchanged formula or diagram does not flicker. The returned
 * promise resolves when the remaining work has finished.
 */
export function enhance(root: HTMLElement, options: EnhanceOptions): Promise<void> {
  const pending: Promise<unknown>[] = [];

  if (!options.interactive) {
    for (const box of root.querySelectorAll<HTMLInputElement>("input[type=checkbox]")) box.setAttribute("disabled", "");
  }

  for (const img of root.querySelectorAll<HTMLImageElement>("img")) {
    const id = attachmentId(img);
    if (!id) continue;
    img.dataset.attachment = id;
    const cached = options.imageMode === "object" ? options.images.cachedObjectUrl(id) : undefined;
    if (cached) {
      img.src = cached;
      continue;
    }
    img.removeAttribute("src");
    const lookup = options.imageMode === "object" ? options.images.objectUrl(id) : options.images.dataUrl(id);
    pending.push(
      lookup.then(
        (url) => (url ? img.setAttribute("src", url) : markMissing(img)),
        () => markMissing(img),
      ),
    );
  }

  const formulas = [...root.querySelectorAll<HTMLElement>(".md-math:not([data-rendered])")];
  if (formulas.length > 0) {
    if (katex) for (const el of formulas) applyMath(katex, el, options.mathOutput);
    else {
      pending.push(
        loadKatex().then(
          (engine) => formulas.forEach((el) => applyMath(engine, el, options.mathOutput)),
          () => undefined,
        ),
      );
    }
  }

  const diagrams = [...root.querySelectorAll<HTMLElement>(".md-mermaid:not([data-rendered])")];
  if (diagrams.length > 0) {
    const previous = lastDiagrams.get(root) ?? [];
    const current: string[] = [];
    lastDiagrams.set(root, current);
    diagrams.forEach((el, index) => {
      const code = el.textContent ?? "";
      const cached = diagramCache.get(`${options.mermaidTheme}|${code}`);
      if (cached) {
        showDiagram(el, code, cached);
        if ("svg" in cached) current[index] = cached.svg;
        else if (previous[index]) current[index] = previous[index];
        return;
      }
      if (previous[index]) {
        el.innerHTML = previous[index];
        el.classList.add("md-pending");
        current[index] = previous[index];
      }
      pending.push(
        drawDiagram(code, options.mermaidTheme).then((diagram) => {
          showDiagram(el, code, diagram);
          if ("svg" in diagram) current[index] = diagram.svg;
        }),
      );
    });
  }

  return Promise.all(pending).then(() => undefined);
}
