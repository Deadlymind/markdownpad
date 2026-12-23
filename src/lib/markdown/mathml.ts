/**
 * Writes the formula behind MathML. A formula copied from a web page arrives without the text it was
 * typed as: the browser leaves that out, because nobody sees it. What it does bring along is MathML.
 */

/** What is read of an element. */
export type Part = { localName: string; children: Iterable<Part>; textContent: string | null; getAttribute: (name: string) => string | null };

const NAMES = /^(?:arccos|arcsin|arctan|arg|cos|cosh|cot|coth|csc|deg|det|dim|exp|gcd|hom|inf|ker|lg|lim|ln|log|max|min|Pr|sec|sin|sinh|sup|tan|tanh)$/;
/** Signs that take what stands over and under them as limits. */
const LIMITS = /^\\(?:sum|prod|coprod|i{0,3}nt|oint|big(?:cup|cap|vee|wedge|oplus|otimes)|lim|max|min|inf|sup|det|gcd|Pr|(?:over|under)brace\b[^]*)$/;
/** Signs with a name, in the order of the alphabet and of what is common. */
const SIGNS = new Map<string, string>(
  "α alpha β beta γ gamma δ delta ϵ epsilon ε varepsilon ζ zeta η eta θ theta ϑ vartheta ι iota κ kappa λ lambda μ mu ν nu ξ xi π pi ϖ varpi ρ rho ϱ varrho σ sigma ς varsigma τ tau υ upsilon ϕ phi φ varphi χ chi ψ psi ω omega Γ Gamma Δ Delta Θ Theta Λ Lambda Ξ Xi Π Pi Σ Sigma Υ Upsilon Φ Phi Ψ Psi Ω Omega ∑ sum ∏ prod ∐ coprod ∫ int ∬ iint ∭ iiint ∮ oint ⋃ bigcup ⋂ bigcap ⋁ bigvee ⋀ bigwedge ⨁ bigoplus ⨂ bigotimes ∞ infty → to ← leftarrow ↔ leftrightarrow ⇒ Rightarrow ⇐ Leftarrow ⇔ Leftrightarrow ↦ mapsto ↑ uparrow ↓ downarrow ≤ le ≥ ge ≠ ne ≈ approx ≡ equiv ∼ sim ≃ simeq ≅ cong ∝ propto ≪ ll ≫ gg × times ÷ div ⋅ cdot ± pm ∓ mp ∘ circ ∙ bullet ⋆ star ∈ in ∉ notin ∋ ni ⊂ subset ⊆ subseteq ⊃ supset ⊇ supseteq ∪ cup ∩ cap ∖ setminus ∅ emptyset ∀ forall ∃ exists ¬ neg ∧ wedge ∨ vee ⊕ oplus ⊗ otimes ⊥ perp ⊢ vdash ⊨ models ∠ angle ∂ partial ∇ nabla ℏ hbar ℓ ell ℜ Re ℑ Im … ldots ⋯ cdots ⋮ vdots ⋱ ddots ⟨ langle ⟩ rangle ⌊ lfloor ⌋ rfloor ⌈ lceil ⌉ rceil ′ prime † dagger ∣ mid ∥ parallel \\ backslash"
    .split(" ")
    .flatMap((sign, at, all) => (at % 2 ? [] : [[sign, `\\${all[at + 1]}`] as const])),
);
for (const sign of "{}%$#&_") SIGNS.set(sign, `\\${sign}`);
SIGNS.set("−", "-").set("∗", "*").set("‖", "\\|");
const OVER: Record<string, string> = { "^": "hat", "ˆ": "hat", "~": "tilde", "˜": "tilde", "ˇ": "check", "ˉ": "bar", "¯": "bar", "‾": "overline", "⃗": "vec", "→": "overrightarrow", "←": "overleftarrow", "˙": "dot", "¨": "ddot", "˘": "breve", "´": "acute", "ˊ": "acute", "`": "grave", "ˋ": "grave", "˚": "mathring", "⏞": "overbrace" };
const UNDER: Record<string, string> = { "‾": "underline", _: "underline", "⏟": "underbrace" };
const WIDE: Record<string, string> = { hat: "widehat", tilde: "widetilde", check: "widecheck" };
const LETTERS: Record<string, string> = { normal: "mathrm", bold: "mathbf", "double-struck": "mathbb", script: "mathcal", fraktur: "mathfrak", "sans-serif": "mathsf", monospace: "mathtt", "bold-italic": "boldsymbol" };
/** Gaps by their width, and some of them as the letters that the typesetter writes for them. */
const GAPS: Record<string, string> = { "-0.1667": "\\!", "0.1667": "\\,", "0.2222": "\\:", "0.2778": "\\;", "1": "\\quad", "2": "\\qquad", "\u2009": "\\,", "\u2005": "\\:", "\u2005\u200a": "\\;", "\u2009\u2063": "\\!", "\u200a": "" };
const SIZES: Record<string, string> = { "1.2em": "big", "1.8em": "Big", "2.4em": "bigg", "3em": "Bigg" };
const STROKES: Record<string, string> = { box: "boxed", updiagonalstrike: "cancel", downdiagonalstrike: "bcancel", "updiagonalstrike downdiagonalstrike": "xcancel" };

const wordsOf = (part: Part): string => (part.textContent ?? "").replace(/[\u2061-\u2064\u200b]/g, "").trim();
/** A bracket that grows with what it holds. One with a size of its own is a sign like any other. */
const isFence = (part?: Part): part is Part => part?.localName === "mo" && part.getAttribute("fence") === "true" && !SIZES[part.getAttribute("minsize") ?? ""];
/** "\alpha x", and not "\alphax". Upright letters in a row are one word. */
const join = (pieces: string[]): string =>
  pieces
    .reduce((before, piece) => (/\\[a-z]+$/i.test(before) && /^[a-z]/i.test(piece) ? `${before} ${piece}` : before + piece), "")
    .replace(/(?:\\mathrm\{[a-z]+\}){2,}/gi, (word) => `\\mathrm{${word.replace(/\\mathrm|[{}]/g, "")}}`);

function letters(part: Part): string {
  // What has something over or under it is wrapped into another sign.
  if ([...part.children].length > 0) return inside(part).replace(/^\\mathrm\{mod\}$/, "\\bmod");
  const words = wordsOf(part);
  const look = LETTERS[part.getAttribute("mathvariant") ?? ""];
  if (part.localName === "mi" && words.length > 1 && (!look || look === "mathrm")) return NAMES.test(words) ? `\\${words}` : `\\operatorname{${words}}`;
  // A single line is a bar beside a letter, and a sign of its own between two of them.
  const size = SIZES[part.getAttribute("minsize") ?? ""];
  if (/^[∣∥]$/.test(words) && (size || part.localName === "mi" || part.getAttribute("fence") === "true")) return (size ? `\\${size}` : "") + (words === "∣" ? "|" : "\\|");
  if (part.localName === "mn") return look ? `\\${look}{${words}}` : words.replaceAll(",", "{,}");
  const signs = [...words].map((sign) => SIGNS.get(sign) ?? sign);
  if (size) return `\\${size}${part.getAttribute("fence") !== "true" ? "" : /^[([{⟨⌊⌈]/.test(words) ? "l" : "r"}${signs.join("")}`;
  return look && (look !== "mathrm" || /^[a-z]/i.test(words)) ? `\\${look}{${words}}` : join(signs);
}

function table(part: Part, kind = /^right left/.test(part.getAttribute("columnalign") ?? "") ? "aligned" : "matrix"): string {
  // Every cell says once more which size it has.
  const cell = (one: Part) => inside([...one.children].length === 1 && [...one.children][0].localName === "mstyle" ? [...one.children][0] : one);
  const rows = [...part.children].map((row) => [...row.children].filter(({ localName }) => localName === "mtd").map(cell).join(" & "));
  return `\\begin{${kind}} ${rows.join(" \\\\ ")} \\end{${kind}}`;
}

function row(parts: Part[]): string {
  const [first] = parts;
  const last = parts.at(-1);
  const opens = isFence(first);
  const closes = isFence(last);
  if ((!opens && !closes) || parts.length < 2) return join(parts.map(texOf));
  const middle = parts.slice(opens ? 1 : 0, closes ? -1 : undefined);
  if (middle.length === 1 && middle[0].localName === "mfrac" && /^0/.test(middle[0].getAttribute("linethickness") ?? "") && wordsOf(first) === "(") return `\\binom${[...middle[0].children].map(group).join("")}`;
  if (!closes && middle.length === 1 && middle[0].localName === "mtable" && wordsOf(first) === "{") return table(middle[0], "cases");
  return `\\left${(opens && letters(first)) || "."} ${join(middle.map(texOf))} \\right${(closes && letters(last as Part)) || "."}`;
}

const inside = (part: Part): string => row([...part.children]);
const group = (part?: Part): string => `{${part ? texOf(part) : ""}}`;
/** "x^2" rather than "{x}^{2}", where one sign is all there is. */
const small = (tex: string): string => (/^(?:[^\\{}\s]|\\[a-z]+)$/i.test(tex) ? tex : `{${tex}}`);

/** Something with a part above it, below it, or both. */
function scripts(part: Part): string {
  const [base, second, third] = [...part.children];
  const name = part.localName;
  const [below, above] = /^m(?:sup|over)$/.test(name) ? [undefined, second] : [second, third];
  const tex = base ? texOf(base) : "";
  if (!name.startsWith("ms") && !LIMITS.test(tex)) {
    const accent = (list: Record<string, string>, sign?: Part) => (sign?.localName === "mo" ? list[wordsOf(sign)] : undefined);
    const over = accent(OVER, above);
    if (over && !below) return `\\${(above?.getAttribute("stretchy") === "true" && WIDE[over]) || over}{${tex}}`;
    const under = accent(UNDER, below);
    if (under && !above) return `\\${under}{${tex}}`;
    // An arrow grows with what is written over it.
    if (/^\\(?:to|leftarrow)$/.test(tex) && above) return `\\x${tex === "\\to" ? "right" : "left"}arrow${below ? `[${texOf(below)}]` : ""}${group(above)}`;
    const lower = below ? `\\underset${group(below)}{${tex}}` : tex;
    return above ? `\\overset${group(above)}{${lower}}` : lower;
  }
  const primes = above ? wordsOf(above) : "";
  const foot = below ? `_${small(texOf(below))}` : "";
  const head = /^′+$/.test(primes) ? "'".repeat(primes.length) : above ? `^${small(texOf(above))}` : "";
  return `${/^(?:\\?[^]|\\[a-z]+(?:\{[^{}]*\})?)$/i.test(tex) || LIMITS.test(tex) || /^\\left[^]*\\right\S+$/.test(tex) ? tex : `{${tex}}`}${foot}${head}`;
}

/** The formula as someone would type it. */
export function texOf(part: Part): string {
  const [first, second] = part.children;
  switch (part.localName) {
    case "mi":
    case "mn":
    case "mo":
      return letters(part);
    case "mtext": {
      const gap = GAPS[part.textContent ?? ""];
      if (gap !== undefined) return gap;
      return wordsOf(part) ? `\\text{${(part.textContent ?? "").replace(/\u00a0/g, " ").replace(/[{}%$#&_\\]/g, (sign) => (sign === "\\" ? "" : `\\${sign}`))}}` : "\\ ";
    }
    case "mspace": {
      if (part.getAttribute("linebreak") === "newline") return " \\\\ ";
      const width = parseFloat(part.getAttribute("width") ?? "");
      return width ? (GAPS[String(Math.round(width * 1e4) / 1e4)] ?? `\\hspace{${width}em}`) : "";
    }
    case "mfrac":
      return /^0/.test(part.getAttribute("linethickness") ?? "") ? `{${texOf(first)} \\atop ${texOf(second)}}` : `\\frac${group(first)}${group(second)}`;
    case "msqrt":
      return `\\sqrt{${inside(part)}}`;
    case "mroot":
      return `\\sqrt[${texOf(second)}]${group(first)}`;
    case "msub":
    case "msup":
    case "msubsup":
    case "munder":
    case "mover":
    case "munderover":
      return scripts(part);
    case "mtable":
      return table(part);
    case "mstyle":
      // A fraction in the size it does not have by itself at this place.
      return first?.localName === "mfrac" && !second && !first.getAttribute("linethickness") ? `\\${part.getAttribute("displaystyle") === "true" ? "d" : "t"}${texOf(first).slice(1)}` : inside(part);
    case "menclose": {
      const stroke = STROKES[part.getAttribute("notation") ?? ""];
      return stroke ? `\\${stroke}{${inside(part)}}` : inside(part);
    }
    case "mphantom":
      return `\\phantom{${inside(part)}}`;
    case "annotation":
    case "annotation-xml":
      return "";
    default:
      return inside(part);
  }
}
