import { locale, t } from "@/i18n";

/** Beginnings for an empty document. Each one is short, complete, and says by example how it is used. */

export type Template = { id: string; title: string; note: string; make: () => string };

const today = () => new Intl.DateTimeFormat(locale(), { dateStyle: "long" }).format(new Date());

const minutes = () => `# ${t("Minutes")}

${today()}

- **${t("Present")}:** ${t("everyone who had been promised cake")}
- **${t("Excused")}:** ${t("the cake")}

## ${t("What was decided")}

1. ${t("Meetings end when the biscuits do.")}
2. 

## ${t("Who does what")}

| ${t("Task")} | ${t("Who")} | ${t("Until")} |
| --- | --- | --- |
| ${t("Buy biscuits")} | ${t("the last one to arrive")} | ${t("next time")} |

## ${t("Left for next time")}

- [ ] ${t("Find out who books these meetings")}
`;

const readme = () => `# ${t("Project name")}

${t("One sentence that says what this does, and for whom.")}

## ${t("Installation")}

\`\`\`sh
npm install project-name
\`\`\`

## ${t("Usage")}

\`\`\`js
import { greet } from "project-name";

greet("world");
\`\`\`

## ${t("Good to know")}

- ${t("What it does not do, so that nobody has to find out")}
- ${t("Where to ask when it does not work")}

## ${t("Licence")}

MIT
`;

const letter = () => `${today()}

## ${t("Your trumpet, seven in the morning")}

${t("Dear neighbour,")}

${t("thank you for the concert on Sunday. The high notes came through the wall very well.")}

${t("Could we agree on ten o’clock? I would bring the coffee.")}

${t("Kind regards")}

*${t("Your name")}*
`;

const recipe = () => `# ${t("Pancakes for two")}

*${t("Twenty minutes, or thirty with a good song on.")}*

## ${t("You need")}

- [ ] ${t("200 g flour")}
- [ ] ${t("2 eggs")}
- [ ] ${t("300 ml milk")}
- [ ] ${t("a pinch of salt")}

## ${t("How it is done")}

1. ${t("Whisk everything until nobody can prove there were lumps.")}
2. ${t("Let the batter rest for ten minutes. Do the same.")}
3. ${t("Fry thin in butter, two minutes on each side.")}

> ${t("The first one is never pretty. The cook eats it.")}
`;

const slides = () => `# ${t("The case for shorter meetings")}

${t("A talk in four slides")}

---

## ${t("The problem")}

- ${t("We meet to plan the next meeting")}
- ${t("The next meeting is about this one")}

---

## ${t("The idea")}

${t("Stand up. Say it. **Sit down again**, somewhere else.")}

---

# ${t("Thank you")}

${t("This took four minutes. You are welcome.")}
`;

export const templates: readonly Template[] = [
  { id: "minutes", title: "Minutes", note: "Who was there, what was decided, who does what", make: minutes },
  { id: "readme", title: "Readme", note: "What a project is for, how to install it and how to use it", make: readme },
  { id: "letter", title: "Letter", note: "Date, subject, and a kind way to bring it up", make: letter },
  { id: "recipe", title: "Recipe", note: "A shopping list to tick off, and the steps", make: recipe },
  { id: "slides", title: "Slides", note: "Four slides, parted by three dashes", make: slides },
];
