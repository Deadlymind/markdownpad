import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, validateSettings } from "./settings";

describe("validateSettings", () => {
  it("falls back to the default for anything it does not know", () => {
    expect(validateSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(validateSettings("text")).toEqual(DEFAULT_SETTINGS);
    expect(validateSettings({ viewMode: "sideways", splitRatio: Number.NaN, math: "yes", editorFontSize: {} })).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps the line between the panes in reach", () => {
    expect(validateSettings({ splitRatio: 7 }).splitRatio).toBe(0.8);
    expect(validateSettings({ splitRatio: -1 }).splitRatio).toBe(0.2);
  });

  it("takes over what someone has chosen in the classic design", () => {
    // 14 px in its typeface look like 17 px in this one, and distraction-free is a view there.
    expect(validateSettings({ viewMode: "focus", editorFontSize: 14, previewTheme: "compact" })).toMatchObject({ viewMode: "editor", quiet: true, editorFontSize: 17, previewTheme: "compact" });
    expect(validateSettings({ version: 2, editorFontSize: 14 }).editorFontSize).toBe(14);
  });

  it("does not take what the classic design begins with for a choice", () => {
    const classic = { viewMode: "split", previewTheme: "github", syncScroll: true, math: true, mermaid: true, convertPaste: true, spellcheck: false, sidebarOpen: true, sidebarTab: "documents", splitRatio: 0.5, editorFontSize: 14 };
    expect(validateSettings(classic)).toEqual(DEFAULT_SETTINGS);
    expect(validateSettings({ ...classic, math: false, sidebarOpen: false })).toEqual({ ...DEFAULT_SETTINGS, math: false });
    // From this design they are.
    expect(validateSettings({ version: 2, previewTheme: "github", sidebarOpen: true })).toMatchObject({ previewTheme: "github", sidebarOpen: true });
  });

  it("keeps the text at a size that can be read", () => {
    expect(validateSettings({ version: 2, editorFontSize: 21.4 }).editorFontSize).toBe(21);
    expect(validateSettings({ version: 2, editorFontSize: 400 }).editorFontSize).toBe(28);
    expect(validateSettings({ version: 2, editorFontSize: 1 }).editorFontSize).toBe(13);
  });
});
