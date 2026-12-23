import type { MouseEvent } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";

/** What the browser may follow, in a tab of its own. */
const WEB = /^(?:(?:https?|mailto|tel):|\/\/)/i;

/** The name of a place in the document. */
function placeOf(href: string): string {
  try {
    return decodeURIComponent(href.slice(1));
  } catch {
    // Not written the way addresses are: taken as it stands.
    return href.slice(1);
  }
}

/** Answers a click on a link of the document, and says whether there was one. The editor itself is never left. */
export function followLink(event: MouseEvent, goTo: (place: string) => void): boolean {
  const href = event.target instanceof Element ? event.target.closest("a, area")?.getAttribute("href")?.trim() : undefined;
  if (href === undefined) return false;
  if (WEB.test(href)) return true;
  event.preventDefault();
  if (href === "") toast("This link has no address yet", { id: "link" });
  else if (href.startsWith("#")) goTo(placeOf(href));
  else toast("This link leads to a file beside your document", { id: "link", description: t("“{address}” is not here in the editor. An exported page finds it in its own folder.", { address: href }) });
  return true;
}
