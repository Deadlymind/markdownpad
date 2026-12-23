import katex from "katex";
import { describe, expect, it } from "vitest";
import { type Part, texOf } from "./mathml";

/** Reads what the typesetter writes. There is no browser here. */
function read(markup: string): Part {
  const root = { localName: "root", attributes: "", children: [] as Node[], words: "" };
  type Node = { localName: string; attributes: string; children: Node[]; words: string };
  const open: Node[] = [root];
  const plain = (text: string) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
  for (const [, closing, name, attributes, words] of markup.matchAll(/<(\/?)([\w-]+)([^>]*)>|([^<]+)/g)) {
    if (words !== undefined) for (const one of open) one.words += plain(words);
    else if (closing) open.pop();
    else {
      const node = { localName: name, attributes, children: [], words: "" };
      open[open.length - 1].children.push(node);
      if (!attributes.endsWith("/")) open.push(node);
    }
  }
  const part = ({ localName, attributes, children, words }: Node): Part => ({
    localName,
    textContent: words,
    children: children.map(part),
    getAttribute: (wanted) => new RegExp(`\\s${wanted}="([^"]*)"`).exec(attributes)?.[1] ?? null,
  });
  return part(root);
}

const typeset = (tex: string, display: boolean): string => katex.renderToString(tex, { output: "mathml", displayMode: display, throwOnError: true, strict: "ignore" }).replace(/<annotation[^]*?<\/annotation>/, "").replaceAll("<mspace></mspace>", "");

const formulas = [
  "x", "a_1^2 + b", "x^{n+1} - y_{ij}", "f'(x) = f''(x)", "\\frac{1}{2}", "\\frac12 + \\dfrac{a+b}{c}", "\\sqrt{x} + \\sqrt[3]{y^2}", "\\alpha\\beta + \\Gamma \\cdot \\Omega",
  "\\sin x + \\cos(2\\pi x) + \\ln 2", "\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}", "\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}", "\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1", "\\max_{a \\in A} q(a)",
  "\\hat{x} + \\bar{y} + \\vec{v} + \\dot{q} + \\ddot{q} + \\tilde{z}", "\\widehat{abc} + \\widetilde{abc} + \\overline{a+b} + \\underline{c}", "\\overbrace{a+b}^{n} + \\underbrace{c+d}_{m}",
  "\\left( \\frac{a}{b} \\right)^2", "\\left[ x \\right] \\left\\{ y \\right\\}", "\\left| \\frac{x}{y} \\right|", "|x| \\le \\|y\\|", "\\binom{n}{k} = \\frac{n!}{k!(n-k)!}",
  "\\begin{pmatrix} 1 & 0 \\\\ 0 & 1 \\end{pmatrix}", "\\begin{cases} 1 & x > 0 \\\\ 0 & x \\le 0 \\end{cases}", "\\begin{aligned} a &= b + c \\\\ &= d \\end{aligned}", "\\begin{matrix} a & b \\\\ c & d \\end{matrix}",
  "\\mathbb{R}^n \\to \\mathbb{C}", "\\mathbf{A}\\mathbf{x} = \\mathbf{b}", "\\mathcal{L} + \\mathfrak{g}", "\\mathrm{d}x", "\\text{if } x > 0", "50\\% \\text{ of } \\$3", "\\{1, 2, \\ldots, n\\}", "A \\subseteq B \\cup C \\cap D",
  "\\nabla \\times \\vec{E} = -\\frac{\\partial \\vec{B}}{\\partial t}", "\\operatorname{rank}(A) = 2", "P(A \\mid B) = \\frac{P(B \\mid A)\\,P(A)}{P(B)}", "a \\equiv b \\pmod{n}", "a \\bmod b = 0", "x \\quad y \\qquad z \\; w \\! v", "\\overset{!}{=} + \\underset{x}{y}",
  "\\xrightarrow{f} \\xleftarrow{g}", "\\prod_{p} \\frac{1}{1-p^{-s}}", "\\iint_D f \\, dA", "E = mc^2", "\\hbar \\omega + \\ell + \\emptyset", "a \\ne b, a \\approx b, a \\pm b", "(a+b)^2 [c]_d", "\\log_2 8 = 3", "{x^2}^3", "\\bigl( a \\bigr)", "1{,}000.5",
  "\\mathcal{O}(n \\log n)", "\\boxed{x = 1}", "\\cancel{x} + y", "\\bigcup_{i \\in I} A_i", "\\Big| \\frac{a}{b} \\Big|", "\\epsilon \\varepsilon \\phi \\varphi \\theta \\vartheta", "a_{n_k}^{2^m}", "\\left. \\frac{x}{y} \\right|_{0}",
  "\\begin{bmatrix} \\frac{1}{2} & x_1 \\\\ \\vdots & \\ddots \\end{bmatrix}", "\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}", "x \\in \\{0, 1\\}^*", "\\sqrt{\\frac{1}{N} \\sum_{i=1}^N (x_i - \\mu)^2}", "\\Pr[X \\ge a] \\le \\frac{\\mathbb{E}[X]}{a}",
];

describe("texOf", () => {
  for (const tex of formulas) {
    it(`finds a way to type ${tex} that looks the same`, () => {
      for (const display of [false, true]) {
        const page = typeset(tex, display);
        const typed = texOf(read(page));
        expect(typeset(typed, display), typed).toBe(page);
      }
    });
  }

  it("types the way people do", () => {
    const again = (tex: string) => texOf(read(typeset(tex, false)));
    for (const tex of ["a_1^2+b", "\\frac{1}{2}", "\\sqrt{x}", "\\sin x", "f'(x)", "\\sum_{i=1}^ni", "\\alpha\\le\\beta", "a\\mid b", "|x|", "\\{0,1\\}^*", "\\left. \\frac{x}{y} \\right|_0", "\\int_0^\\infty f(x)\\,dx", "\\begin{cases} 1 & x \\\\ 0 & y \\end{cases}", "\\begin{matrix} a & b \\\\ c & d \\end{matrix}"]) expect(again(tex)).toBe(tex);
  });

  it("drops what cannot be seen, and stands an empty formula", () => {
    expect(texOf(read("<math></math>"))).toBe("");
    expect(texOf(read("<math><mi>f</mi><mo>\u2061</mo><annotation>f x</annotation></math>"))).toBe("f");
  });
});
