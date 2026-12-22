import { plural, t } from "@/i18n";

/** The documents on the home page, in the visitor's language. They are ordinary Markdown. */

export const heroText = (): string =>
  [
    `# ${t("Plain text becomes a finished page")}`,
    "",
    t("The signs on the left are **Markdown**. Drag the line across them and they turn into *type*: headings, lists, tables. Click anywhere and keep writing."),
    "",
    "---",
    "",
    `| ${t("The sign")} | ${t("Where it goes")} | ${t("What the page shows")} |`,
    "| --- | --- | --- |",
    `| ${t("Hash")} | ${t("in front of a line")} | ${t("a heading")} |`,
    `| ${t("Two stars")} | ${t("around a word")} | **${t("bold type")}** |`,
    `| ${t("Pipes")} | ${t("between the cells")} | ${t("this table")} |`,
    "",
    `- [x] ${t("Free, with no account")}`,
    `- [x] ${t("Saved on this device and nowhere else")}`,
    `- [ ] ${t("Your turn: click here and write")}`,
  ].join("\n");

export const formulaText = (): string =>
  [
    `## ${t("Formulas, set like a textbook")}`,
    "",
    "$$",
    "\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}",
    "$$",
    "",
    t("It took eighty-four years to solve this sum. Typing it takes one line."),
  ].join("\n");

/** A label for Mermaid, which reads quotation marks as the end of it. */
const label = (text: string) => `"${text.replaceAll('"', "”")}"`;

/** From left to right where there is room, from top to bottom on a phone. */
export const diagramText = (direction: "LR" | "TD"): string =>
  [
    `## ${t("Diagrams, drawn from a few words")}`,
    "",
    "```mermaid",
    `flowchart ${direction}`,
    `  A[${label(t("First draft"))}] --> B[${label(t("Read it aloud"))}]`,
    `  B --> C{${label(t("Did you stumble?"))}}`,
    `  C -->|${label(t("Yes"))}| A`,
    `  C -->|${label(t("No"))}| D[${label(t("Print it"))}]`,
    "```",
    "",
    t("Change a word and the drawing changes with it. The arrows find their own way."),
  ].join("\n");

/** `languages` is how many the highlighter knows. */
export const codeText = (languages: number): string =>
  [
    `## ${t("Code, with its colours on")}`,
    "",
    "```js",
    `// ${t("Words that only clear their throat")}`,
    'const hedges = ["basically", "really"];',
    "",
    "function tighten(draft) {",
    "  return draft",
    '    .split(" ")',
    "    .filter((w) => !hedges.includes(w))",
    '    .join(" ");',
    "}",
    "```",
    "",
    plural(languages, "{count} language is recognised, and every letter stays where you typed it.", "{count} languages are recognised, and every letter stays where you typed it."),
  ].join("\n");

/** One sentence on its way to becoming a good one. */
export const draftTexts = (): string[] => [
  t("It was a dark and stormy night, and basically everyone in the house was really quite tired."),
  t("It was a dark and stormy night, and everyone in the house was tired."),
  t("The night was dark. Everyone was tired."),
  t("Nobody slept."),
];
