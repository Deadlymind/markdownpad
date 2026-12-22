import { BookOpen, Columns2, type LucideIcon, PenLine, Presentation } from "lucide-react";
import type { ViewMode } from "@/lib/settings";

type View = { mode: ViewMode; name: string; icon: LucideIcon; keys: string };

/** The ways to look at a document: four places the line can stand. */
export const views: readonly View[] = [
  { mode: "editor", name: "Write", icon: PenLine, keys: "alt+1" },
  { mode: "split", name: "Split view", icon: Columns2, keys: "alt+2" },
  { mode: "preview", name: "Read", icon: BookOpen, keys: "alt+3" },
  { mode: "slides", name: "Slides", icon: Presentation, keys: "alt+5" },
];

/** On a Mac, Option and a digit type a sign. */
export const altWorks = (): boolean => !/Mac|iP(hone|ad|od)/.test(navigator.platform);
