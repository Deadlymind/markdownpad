export type ViewMode = "editor" | "split" | "preview" | "slides";
export type PreviewTheme = "serif" | "github" | "compact";
export type SidebarTab = "documents" | "outline" | "versions";

export type Settings = {
  viewMode: ViewMode;
  previewTheme: PreviewTheme;
  syncScroll: boolean;
  math: boolean;
  mermaid: boolean;
  convertPaste: boolean;
  spellcheck: boolean;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  /** Share of the split view given to the source, from 0.2 to 0.8. */
  splitRatio: number;
  editorFontSize: number;
  /** Dims everything but the paragraph the caret is in. */
  focusParagraph: boolean;
  /** Keeps the line being written in the middle of the screen. */
  typewriter: boolean;
  /** Hides every control. */
  quiet: boolean;
};

/** The settings that are on or off. */
export type Switch = { [Key in keyof Settings]: Settings[Key] extends boolean ? Key : never }[keyof Settings];

export const DEFAULT_SETTINGS: Settings = {
  viewMode: "split",
  previewTheme: "serif",
  syncScroll: true,
  math: true,
  mermaid: true,
  convertPaste: true,
  spellcheck: false,
  sidebarOpen: false,
  sidebarTab: "documents",
  splitRatio: 0.5,
  editorFontSize: 17,
  focusParagraph: false,
  typewriter: false,
  quiet: false,
};

export const PREVIEW_THEMES: { value: PreviewTheme; label: string; hint: string }[] = [
  { value: "serif", label: "Book", hint: "Bookish, for long reads" },
  { value: "github", label: "GitHub", hint: "Clean sans-serif, like a README" },
  { value: "compact", label: "Compact", hint: "Dense, for notes and specs" },
];

/** Sizes of the typed text, in pixels. */
export const SIZES = { min: 13, max: 28 } as const;

const KEY = "markdownpad:preferences";
/**
 * Where the classic design keeps its settings. This one only reads there, until someone has set
 * something here. While it was the only design it kept its own in the same place, marked as version 2.
 */
const CLASSIC = "markdownpad:settings";
/**
 * Raised when stored settings mean something else than before. The classic design sets the source in a
 * typeface that looks larger at the same size, so sizes without this mark go up by three steps.
 */
const VERSION = 2;

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

/** Settings read from storage are untrusted: anything unexpected falls back to the default. */
export function validateSettings(raw: unknown): Settings {
  const s = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== "object") return s;
  const r = { ...raw } as Record<string, unknown>;
  // The classic design stores all of its settings as soon as one is changed. What it begins with is nobody's choice.
  if (r.version !== VERSION) {
    if (r.previewTheme === "github") delete r.previewTheme;
    if (r.sidebarOpen === true) delete r.sidebarOpen;
  }
  if (isOneOf(r.viewMode, ["editor", "split", "preview", "slides"] as const)) s.viewMode = r.viewMode;
  if (isOneOf(r.previewTheme, ["serif", "github", "compact"] as const)) s.previewTheme = r.previewTheme;
  if (isOneOf(r.sidebarTab, ["documents", "outline", "versions"] as const)) s.sidebarTab = r.sidebarTab;
  for (const key of ["syncScroll", "math", "mermaid", "convertPaste", "spellcheck", "sidebarOpen", "focusParagraph", "typewriter", "quiet"] as const) {
    if (typeof r[key] === "boolean") s[key] = r[key];
  }
  // In the classic design the text alone is a view of its own.
  if (r.viewMode === "focus") {
    s.viewMode = "editor";
    s.quiet = true;
  }
  if (typeof r.splitRatio === "number" && Number.isFinite(r.splitRatio)) s.splitRatio = Math.min(0.8, Math.max(0.2, r.splitRatio));
  if (typeof r.editorFontSize === "number" && Number.isFinite(r.editorFontSize)) {
    const size = r.version === VERSION ? r.editorFontSize : r.editorFontSize + 3;
    s.editorFontSize = Math.round(Math.min(SIZES.max, Math.max(SIZES.min, size)));
  }
  return s;
}

class SettingsStore {
  private state: Settings = DEFAULT_SETTINGS;
  private loaded = false;
  private listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): Settings => {
    if (!this.loaded) {
      this.loaded = true;
      try {
        const raw = localStorage.getItem(KEY) ?? localStorage.getItem(CLASSIC);
        if (raw) this.state = validateSettings(JSON.parse(raw));
      } catch {
        // Unreadable settings are ignored.
      }
    }
    return this.state;
  };

  getServerSnapshot = (): Settings => DEFAULT_SETTINGS;

  update = (patch: Partial<Settings>) => {
    this.state = validateSettings({ ...this.getSnapshot(), ...patch, version: VERSION });
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...this.state, version: VERSION }));
    } catch {
      // Settings still apply for this visit.
    }
    for (const listener of this.listeners) listener();
  };

  /** Turns something on or off, or to the other of the two. */
  turn = (name: Switch, on = !this.getSnapshot()[name]) => {
    const patch: Partial<Settings> = {};
    patch[name] = on;
    this.update(patch);
  };

  /** Back to how a first visitor finds it. */
  forget = () => {
    this.state = DEFAULT_SETTINGS;
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing was stored then.
    }
    for (const listener of this.listeners) listener();
  };
}

export const settingsStore = new SettingsStore();
