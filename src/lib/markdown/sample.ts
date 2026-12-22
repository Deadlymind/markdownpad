import { rtl, t } from "@/i18n";
import { label } from "./diagram";

/** The document a first visitor finds open. It uses every sign once, and says what each is for. */

export const SAMPLE_IMAGE = "sample-committee";

/** A seat at the table: the back of a chair, and the sheet of paper in front of it. */
const seat = (x: number, sign: string) =>
  `<g transform="translate(${x} 0)"><path d="M-56 262V104h112v158" fill="none" stroke="#8cc4d8" stroke-width="5"/><g fill="none" stroke="#16242b" stroke-width="17" stroke-linecap="round" stroke-linejoin="round">${sign}</g><path d="M-34 262l9-15h50l9 15z" fill="#fff" stroke="#16242b" stroke-width="3"/></g>`;

/** Five signs around a table. There is no text in it, so it does for every language. */
export const sampleImageSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400" viewBox="0 0 1200 400"><rect width="1200" height="400" fill="#e6f3f8"/>${[
  seat(150, '<path d="M-10 126l-16 92M24 126L8 218M-34 154h72M-40 190h72"/>'),
  seat(330, '<path d="M0 124v84M-36 145l72 42M36 145l-72 42"/>'),
  seat(510, '<path d="M-36 178h72"/>'),
  seat(690, '<path d="M0 74v146"/>'),
  seat(870, '<path d="M-14 122l26 26"/>'),
  '<path d="M994 262V104h112v158" fill="none" stroke="#8cc4d8" stroke-width="5"/><path d="M1016 262l14-44h40l14 44z" fill="#fff" stroke="#16242b" stroke-width="3"/><circle cx="1050" cy="233" r="5" fill="#c2332b"/><path d="M1051 246q0 7-6 11" fill="none" stroke="#c2332b" stroke-width="6" stroke-linecap="round"/>',
].join("")}<path d="M60 262h1080v18H60z" fill="#16242b"/><path d="M130 280l-24 120M1070 280l24 120" stroke="#16242b" stroke-width="14"/></svg>`;

export function sampleText(): string {
  return `# ${t("Minutes of the punctuation committee")}

${t("The signs met on Tuesday to agree who does what. **Nothing was left open**, except one bracket.")}

![${t("Five signs around a table. The sixth chair is empty.")}](attachment:${SAMPLE_IMAGE})

---

## ${t("Who does what")}

| ${t("Member")} | ${t("Duty")} | ${t("Signature")} |
| --- | --- | :-: |
| ${t("Hash")} | ${t("announces headings")} | \`#\` |
| ${t("Asterisk")} | ${t("leans on *some* words and **raises** others")} | \`*\` |
| ${t("Dash")} | ${t("keeps lists in order")} | \`-\` |
| ${t("Pipe")} | ${t("holds up the tables")} | \`\\|\` |
| ${t("Backtick")} | ${t("speaks only in code")} | \`\` \` \`\` |

${t("The semicolon sent its apologies; nobody had noticed.")}[^1]

[^1]: ${t("It was asked to join two meetings and could not decide which.")}

---

## ${t("To do before the next meeting")}

- [x] ${t("Elect a chair: the hash, as usual")}
- [ ] ${t("Tick this box, here or on the finished page")}
- [ ] ${t("Type a slash at the start of an empty line and see what is on offer")}
- [ ] ${t("Pull the line in the middle to one side, then back")}

---

## ${t("How a meeting runs")}

\`\`\`mermaid
flowchart ${rtl() ? "RL" : "LR"}
  A[${label(t("Somebody raises a hand"))}] --> B{${label(t("Is it a comma?"))}}
  B -->|${label(t("Yes"))}| C[${label(t("Short pause"))}]
  B -->|${label(t("No"))}| D[${label(t("Full stop"))}]
  C --> A
\`\`\`

${t("With $n$ members, the number of possible interruptions is")}

$$
\\binom{n}{2} = \\frac{n(n-1)}{2}
$$

${t("which was approved without being understood.")}

---

## ${t("The agenda, as the backtick insists on writing it")}

\`\`\`js
const agenda = ["roll call", "commas", "cake"];

// ${t("The shortest item goes first. It is always the cake.")}
agenda.sort((a, b) => a.length - b.length);
\`\`\`

> ${t("Let the record show that the full stop had the last word.")}
`;
}
