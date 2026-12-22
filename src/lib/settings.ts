export type ViewMode = "editor" | "split" | "preview" | "focus";
export type PreviewTheme = "github" | "serif" | "compact";
export type SidebarTab = "documents" | "outline";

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
  /** Share of the split view given to the editor, from 0.2 to 0.8. */
  splitRatio: number;
  editorFontSize: number;
};

export const DEFAULT_SETTINGS: Settings = {
  viewMode: "split",
  previewTheme: "github",
  syncScroll: true,
  math: true,
  mermaid: true,
  convertPaste: true,
  spellcheck: false,
  sidebarOpen: true,
  sidebarTab: "documents",
  splitRatio: 0.5,
  editorFontSize: 14,
};

export const PREVIEW_THEMES: { value: PreviewTheme; label: string; hint: string }[] = [
  { value: "github", label: "GitHub", hint: "Clean sans-serif, like a README" },
  { value: "serif", label: "Serif", hint: "Bookish, for long reads" },
  { value: "compact", label: "Compact", hint: "Dense, for notes and specs" },
];

export const FONT_SIZES = [12, 13, 14, 15, 16, 18];

const KEY = "markdownpad:settings";

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

/** Settings read from storage are untrusted: anything unexpected falls back to the default. */
function validate(raw: unknown): Settings {
  const s = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== "object") return s;
  const r = raw as Record<string, unknown>;
  if (isOneOf(r.viewMode, ["editor", "split", "preview", "focus"] as const)) s.viewMode = r.viewMode;
  if (isOneOf(r.previewTheme, ["github", "serif", "compact"] as const)) s.previewTheme = r.previewTheme;
  if (isOneOf(r.sidebarTab, ["documents", "outline"] as const)) s.sidebarTab = r.sidebarTab;
  for (const key of ["syncScroll", "math", "mermaid", "convertPaste", "spellcheck", "sidebarOpen"] as const) {
    if (typeof r[key] === "boolean") s[key] = r[key];
  }
  if (typeof r.splitRatio === "number" && Number.isFinite(r.splitRatio)) s.splitRatio = Math.min(0.8, Math.max(0.2, r.splitRatio));
  if (typeof r.editorFontSize === "number" && FONT_SIZES.includes(r.editorFontSize)) s.editorFontSize = r.editorFontSize;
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
        const raw = localStorage.getItem(KEY);
        if (raw) this.state = validate(JSON.parse(raw));
      } catch {
        // Unreadable settings are ignored.
      }
    }
    return this.state;
  };

  getServerSnapshot = (): Settings => DEFAULT_SETTINGS;

  update = (patch: Partial<Settings>) => {
    this.state = validate({ ...this.getSnapshot(), ...patch });
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch {
      // Settings still apply for this visit.
    }
    for (const listener of this.listeners) listener();
  };
}

export const settingsStore = new SettingsStore();
