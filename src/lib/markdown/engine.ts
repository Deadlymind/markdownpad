import createMarkdownIt from "markdown-it";
import type { MarkdownIt, StateBlock, StateCore, StateInline, Token } from "markdown-it";
import footnote from "markdown-it-footnote";
import type { HLJSApi } from "highlight.js";
import { frontMatterEnd } from "../live/signs";

export type Heading = { level: number; text: string; slug: string; line: number };

export type RenderOptions = {
  math: boolean;
  mermaid: boolean;
  /** Leave the front matter out, as exports do. */
  bodyOnly?: boolean;
};

export type RenderResult = {
  /** Unsanitised HTML. It must go through `sanitizeHtml` before it touches the page. */
  html: string;
  headings: Heading[];
  /** True when a code block asked for a language and the highlighter has not loaded yet. */
  needsHighlighter: boolean;
};

/** One part of a document between two rules. */
export type Slide = {
  /** Unsanitised, like `RenderResult.html`. */
  html: string;
  /** The first source line of the slide. */
  line: number;
  title: string;
  /** Nothing but a heading and a few words: set larger. */
  cover: boolean;
};

type Env = { headings: Heading[]; options: RenderOptions; needsHighlighter: boolean; footnotes?: { list?: Note[] } };
/** A footnote as the plugin remembers it. One that is written where it is mentioned (^[like this]) has its words with it, and no count. */
type Note = { label?: string; count?: number; content?: string; tokens?: Token[] };

// --- Syntax highlighting (loaded on demand) -------------------------------------------------

let hljs: HLJSApi | null = null;
let hljsLoading: Promise<void> | null = null;

/** Loads highlight.js with its common languages. Resolves once code can be highlighted. */
export function loadHighlighter(): Promise<void> {
  hljsLoading ??= import("highlight.js/lib/common").then(
    (mod) => {
      hljs = mod.default;
    },
    (error: unknown) => {
      // Offline, perhaps. The next block of code asks again.
      hljsLoading = null;
      throw error;
    },
  );
  return hljsLoading;
}

const LANGUAGE_ALIASES: Record<string, string> = { sh: "bash", shell: "bash", zsh: "bash", yml: "yaml", "c++": "cpp", "c#": "csharp", text: "plaintext", txt: "plaintext" };

// --- Helpers --------------------------------------------------------------------------------

/** GitHub-style heading anchors: lower case, punctuation removed, spaces to hyphens. */
export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, "")
    .replace(/ /g, "-");
}

function uniqueSlug(base: string, seen: Map<string, number>): string {
  const key = base || "section";
  let count = seen.get(key) ?? 0;
  let slug = count === 0 ? key : `${key}-${count}`;
  // "Intro", "Intro", "Intro 1": the numbered slug may already belong to another heading.
  while (seen.has(slug) && slug !== key) slug = `${key}-${++count}`;
  seen.set(key, count + 1);
  if (slug !== key) seen.set(slug, 1);
  return slug;
}

function inlineText(token: Token | undefined): string {
  if (!token?.children) return token?.content ?? "";
  let text = "";
  for (const child of token.children) {
    if (child.type === "text" || child.type === "code_inline" || child.type === "math_inline") text += child.content;
    else if (child.type === "softbreak" || child.type === "hardbreak") text += " ";
    else if (child.type === "image") text += child.content;
  }
  return text.trim();
}

// --- Maths: $inline$ and $$block$$ ----------------------------------------------------------

function isSpace(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d;
}

/**
 * `$x^2$`. The opening dollar must be followed by a non-space and the closing one must follow a
 * non-space and not be followed by a digit, so prices like "$5 and $10" stay as text.
 */
function mathInline(state: StateInline, silent: boolean): boolean {
  const { src, pos, posMax } = state;
  if (src.charCodeAt(pos) !== 0x24) return false;
  const first = src.charCodeAt(pos + 1);
  if (pos + 1 >= posMax || isSpace(first) || first === 0x24) return false;
  let end = -1;
  for (let i = pos + 1; i < posMax; i++) {
    const code = src.charCodeAt(i);
    if (code === 0x5c) {
      i++;
      continue;
    }
    if (code !== 0x24) continue;
    const before = src.charCodeAt(i - 1);
    const after = i + 1 < posMax ? src.charCodeAt(i + 1) : -1;
    if (!isSpace(before) && !(after >= 0x30 && after <= 0x39)) {
      end = i;
      break;
    }
  }
  if (end < 0) return false;
  if (!silent) {
    const token = state.push("math_inline", "span", 0);
    token.markup = "$";
    token.content = src.slice(pos + 1, end);
  }
  state.pos = end + 1;
  return true;
}

function mathBlock(state: StateBlock, startLine: number, endLine: number, silent: boolean): boolean {
  let pos = state.bMarks[startLine] + state.tShift[startLine];
  let max = state.eMarks[startLine];
  if (state.sCount[startLine] - state.blkIndent >= 4) return false;
  if (pos + 2 > max || state.src.charCodeAt(pos) !== 0x24 || state.src.charCodeAt(pos + 1) !== 0x24) return false;

  const firstLine = state.src.slice(pos + 2, max);
  const lines: string[] = [];
  let next = startLine;
  let found = false;
  if (firstLine.trim().endsWith("$$")) {
    lines.push(firstLine.trim().slice(0, -2));
    found = true;
  } else {
    lines.push(firstLine);
    for (next = startLine + 1; next < endLine; next++) {
      pos = state.bMarks[next] + state.tShift[next];
      max = state.eMarks[next];
      if (pos < max && state.sCount[next] < state.blkIndent) break;
      const line = state.src.slice(pos, max);
      if (line.trim().endsWith("$$")) {
        lines.push(line.trim().slice(0, -2));
        found = true;
        break;
      }
      lines.push(line);
    }
  }
  if (!found) return false;
  if (silent) return true;

  const token = state.push("math_block", "div", 0);
  token.block = true;
  token.markup = "$$";
  token.content = lines.join("\n").trim();
  token.map = [startLine, next + 1];
  state.line = next + 1;
  return true;
}

// --- Source lines, heading anchors and task lists -------------------------------------------

function annotate(state: StateCore): void {
  const env = state.env as Env;
  const tokens = state.tokens;
  const seen = new Map<string, number>();

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];

    // Every block remembers the source line it came from; scroll sync is built on this.
    if (token.map && token.nesting >= 0 && token.type !== "inline") {
      token.attrSet("data-line", String(token.map[0]));
    }

    if (token.type === "heading_open") {
      const text = inlineText(tokens[i + 1]);
      const slug = uniqueSlug(slugify(text), seen);
      token.attrSet("id", slug);
      env.headings.push({ level: Number(token.tag.slice(1)), text, slug, line: token.map?.[0] ?? 0 });
    }

    if (token.type === "inline" && tokens[i - 1]?.type === "paragraph_open" && tokens[i - 2]?.type === "list_item_open") {
      const first = token.children?.[0];
      const match = first?.type === "text" ? /^\[([ xX])\](?:\s+|$)/.exec(first.content) : null;
      if (first && match && token.children) {
        const checked = match[1] !== " ";
        first.content = first.content.slice(match[0].length);
        const box = new state.Token("html_inline", "", 0);
        // The box has no label of its own: the words of its item say what it is for.
        const label = inlineText(token).slice(0, 120);
        box.content = `<input type="checkbox" class="task-list-item-checkbox"${checked ? " checked" : ""}${label ? ` aria-label="${state.md.utils.escapeHtml(label)}"` : ""}> `;
        token.children.unshift(box);
        const item = tokens[i - 2];
        item.attrJoin("class", "task-list-item");
        for (let j = i - 3; j >= 0; j--) {
          const candidate = tokens[j];
          if (candidate.level === item.level - 1 && (candidate.type === "bullet_list_open" || candidate.type === "ordered_list_open")) {
            if (!String(candidate.attrGet("class") ?? "").includes("contains-task-list")) candidate.attrJoin("class", "contains-task-list");
            break;
          }
        }
      }
    }
  }
}

// --- Footnotes ------------------------------------------------------------------------------

/**
 * Puts the footnotes at the end of the document. The plugin has a rule of its own for this, which copies
 * the whole document once for every note: a second and more in a long text. This one walks through it once.
 */
function notesLast(state: StateCore): void {
  const { footnotes } = state.env as Env;
  if (!footnotes) return;
  const told = new Map<string, Token[]>();
  const page: Token[] = [];
  let into = page;
  for (const token of state.tokens) {
    if (token.type === "footnote_reference_open") told.set((token.meta as { label: string }).label, (into = []));
    else if (token.type === "footnote_reference_close") into = page;
    else into.push(token);
  }
  state.tokens = page;
  if (!footnotes.list) return;
  const add = (type: string, tag: string, nesting: 1 | 0 | -1, more: Partial<Token> = {}) => page.push(Object.assign(new state.Token(type, tag, nesting), more));
  add("footnote_block_open", "", 1);
  footnotes.list.forEach(({ label, count = 1, content, tokens }, id) => {
    add("footnote_open", "", 1, { meta: { id, label } });
    if (tokens) {
      add("paragraph_open", "p", 1, { block: true });
      add("inline", "", 0, { children: tokens, content: content ?? "" });
      add("paragraph_close", "p", -1, { block: true });
    } else for (const token of told.get(label ?? "") ?? []) page.push(token);
    // The arrows back stand in the last paragraph, not under it.
    const last = page.at(-1)?.type === "paragraph_close" ? page.pop() : undefined;
    for (let subId = 0; subId < Math.max(1, count); subId++) add("footnote_anchor", "", 0, { meta: { id, subId, label } });
    if (last) page.push(last);
    add("footnote_close", "", -1);
  });
  add("footnote_block_close", "", -1);
}

// --- The parser -----------------------------------------------------------------------------

function build(math: boolean): MarkdownIt {
  const md = createMarkdownIt({ html: true, linkify: true, breaks: false, typographer: false });
  md.use(footnote);
  md.core.ruler.at("footnote_tail", notesLast);
  // markdown-it refuses every data: link except a few image types. SVG and AVIF images are added
  // here: an image element never runs scripts, and exported Markdown embeds pictures this way.
  md.validateLink = (url) => {
    const link = url.trim().toLowerCase();
    return /^(?:vbscript|javascript|file|data):/.test(link) ? /^data:image\/(?:gif|png|jpeg|webp|avif|bmp|svg\+xml)[;,]/.test(link) : true;
  };
  const escape = md.utils.escapeHtml;
  const lineAttr = (token: Token) => (token.map ? ` data-line="${token.map[0]}"` : "");

  if (math) {
    md.inline.ruler.after("escape", "math_inline", mathInline);
    md.block.ruler.after("blockquote", "math_block", mathBlock, { alt: ["paragraph", "reference", "blockquote", "list"] });
  }
  // The source of a formula or diagram is carried as the text of its placeholder element, not in
  // an attribute: the sanitiser drops attributes whose value contains sequences such as `-->`,
  // which is an ordinary arrow in a diagram.
  md.renderer.rules.math_inline = (tokens, idx) => `<span class="md-math">${escape(tokens[idx].content)}</span>`;
  md.renderer.rules.math_block = (tokens, idx) => `<div class="md-math md-math-block"${lineAttr(tokens[idx])}>${escape(tokens[idx].content)}</div>\n`;

  // A note has one number, however often it is mentioned.
  md.renderer.rules.footnote_caption = (tokens, idx) => `[${numberOf(tokens[idx]) + 1}]`;
  // Every note says its own number, because slides do not have them all in one list.
  md.renderer.rules.footnote_open = (tokens, idx) => {
    const number = numberOf(tokens[idx]) + 1;
    return `<li id="fn${number}" value="${number}" class="footnote-item">`;
  };

  md.renderer.rules.fence = (tokens, idx, _options, rawEnv) => {
    const env = rawEnv as Env;
    const token = tokens[idx];
    const info = token.info.trim().split(/\s+/)[0].toLowerCase();
    const lang = /^[a-z0-9+#.-]{1,30}$/.test(info) ? info : "";
    const code = token.content;

    if (lang === "mermaid" && env.options.mermaid) {
      return `<div class="md-mermaid"${lineAttr(token)}><pre><code>${escape(code)}</code></pre></div>\n`;
    }
    if (lang === "math" && env.options.math) {
      return `<div class="md-math md-math-block"${lineAttr(token)}>${escape(code.trim())}</div>\n`;
    }

    let body = escape(code);
    let cls = "";
    if (lang) {
      cls = `language-${lang}`;
      const name = LANGUAGE_ALIASES[lang] ?? lang;
      if (!hljs) env.needsHighlighter = true;
      else if (hljs.getLanguage(name)) {
        try {
          body = hljs.highlight(code, { language: name, ignoreIllegals: true }).value;
          cls += " hljs";
        } catch {
          // Fall back to plain escaped code.
        }
      }
    }
    const langAttr = lang ? ` data-lang="${lang}"` : "";
    return `<pre${lineAttr(token)}${langAttr}><code${cls ? ` class="${cls}"` : ""}>${body}</code></pre>\n`;
  };

  md.core.ruler.push("markdownpad_annotate", annotate);
  return md;
}

const parsers = new Map<boolean, MarkdownIt>();

function parserFor(math: boolean): MarkdownIt {
  let md = parsers.get(math);
  if (!md) {
    md = build(math);
    parsers.set(math, md);
  }
  return md;
}

const newEnv = (options: RenderOptions): Env => ({ headings: [], options, needsHighlighter: false });

/**
 * Takes the front matter ("title: …" between two rows of dashes) off the top. Its lines are
 * emptied rather than removed, so every other line keeps its number.
 */
function splitFrontMatter(source: string): { front: [name: string, value: string][]; body: string } {
  if (!source.startsWith("---")) return { front: [], body: source };
  const lines = source.split("\n");
  const end = frontMatterEnd(lines);
  if (end === 0) return { front: [], body: source };
  const front: [string, string][] = [];
  for (const line of lines.slice(1, end)) {
    const entry = /^([^\s#:][^:]*):\s*(.*)$/.exec(line);
    const item = /^\s*-?\s*(.+)$/.exec(line);
    if (entry) front.push([entry[1].trim(), entry[2].trim().replace(/^(["'])(.*)\1$/, "$2")]);
    else if (item && front.length > 0 && !line.trimStart().startsWith("#")) {
      const last = front[front.length - 1];
      last[1] = last[1] ? `${last[1]}, ${item[1].trim()}` : item[1].trim();
    }
  }
  return { front, body: [...lines.slice(0, end + 1).map(() => ""), ...lines.slice(end + 1)].join("\n") };
}

export function renderMarkdown(source: string, options: RenderOptions): RenderResult {
  const md = parserFor(options.math);
  const env = newEnv(options);
  const { front, body } = splitFrontMatter(source);
  const escape = md.utils.escapeHtml;
  const head = front.length && !options.bodyOnly ? `<dl class="md-front" data-line="0">${front.map(([name, value]) => `<dt>${escape(name)}</dt><dd>${escape(value)}</dd>`).join("")}</dl>\n` : "";
  const html = head + md.render(body, env);
  return { html, headings: env.headings, needsHighlighter: env.needsHighlighter };
}

type Group = { line: number; tokens: Token[]; notes: Token[] };

const numberOf = (note: Token): number => (note.meta as { id: number }).id;
/** The footnotes a part of the document mentions. */
const mentioned = (tokens: readonly Token[]): number[] => tokens.flatMap((token) => (token.type === "footnote_ref" ? [numberOf(token)] : mentioned(token.children ?? [])));

/** Footnotes stand at the end of a document. On slides, each belongs under the first one that mentions it. */
function shareNotes(block: readonly Token[], groups: readonly Group[]): void {
  const notes = new Map<number, Token[]>();
  let note: Token[] = [];
  for (const token of block.slice(1, -1)) {
    if (token.type === "footnote_open") notes.set(numberOf(token), (note = []));
    note.push(token);
  }
  for (const group of groups) {
    const here: number[] = [];
    // The list grows while it is read, because one note can mention another.
    const wanted = mentioned(group.tokens);
    for (const id of wanted) {
      if (here.includes(id) || !notes.has(id)) continue;
      here.push(id);
      wanted.push(...mentioned(notes.get(id) ?? []));
    }
    if (here.length === 0) continue;
    here.sort((a, b) => a - b);
    group.notes = [block[0], ...here.flatMap((id) => notes.get(id) ?? []), block[block.length - 1]];
    for (const id of here) notes.delete(id);
  }
}

/**
 * Cuts a document into slides at every row of dashes that stands on its own. The document is read
 * as a whole first, so a link or a footnote defined on another slide still works.
 */
export function renderSlides(source: string, options: RenderOptions): { slides: Slide[]; needsHighlighter: boolean } {
  const md = parserFor(options.math);
  const env = newEnv(options);
  const tokens = md.parse(splitFrontMatter(source).body, env);
  const end = tokens.findIndex(({ type }) => type === "footnote_block_open");
  const groups: Group[] = [{ line: 0, tokens: [], notes: [] }];
  for (const token of end === -1 ? tokens : tokens.slice(0, end)) {
    if (token.type === "hr" && token.level === 0 && token.markup.startsWith("-")) groups.push({ line: token.map?.[1] ?? 0, tokens: [], notes: [] });
    else groups[groups.length - 1].tokens.push(token);
  }
  if (end !== -1) shareNotes(tokens.slice(end), groups);
  const slides = groups
    .filter((group) => group.tokens.length > 0)
    .map((group): Slide => {
      const blocks = group.tokens.filter((token) => token.level === 0 && token.nesting >= 0);
      const heading = group.tokens.findIndex((token) => token.type === "heading_open");
      const words = group.tokens.find((token, index) => token.type === "inline" && index > heading);
      return {
        html: md.renderer.render([...group.tokens, ...group.notes], md.options, env),
        line: blocks[0]?.map?.[0] ?? group.line,
        title: inlineText(words),
        cover: blocks.length <= 3 && blocks.some((token) => token.tag === "h1") && blocks.every((token) => token.type === "heading_open" || token.type === "paragraph_open"),
      };
    });
  return { slides, needsHighlighter: env.needsHighlighter };
}
