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

  it("carries over what an earlier version stored", () => {
    // 14 px in the old typeface looked like 17 px in the new one, and distraction-free was a view.
    expect(validateSettings({ viewMode: "focus", editorFontSize: 14, previewTheme: "github" })).toMatchObject({ viewMode: "editor", quiet: true, editorFontSize: 17, previewTheme: "github" });
    expect(validateSettings({ version: 2, editorFontSize: 14 }).editorFontSize).toBe(14);
  });

  it("keeps the text at a size that can be read", () => {
    expect(validateSettings({ version: 2, editorFontSize: 21.4 }).editorFontSize).toBe(21);
    expect(validateSettings({ version: 2, editorFontSize: 400 }).editorFontSize).toBe(28);
    expect(validateSettings({ version: 2, editorFontSize: 1 }).editorFontSize).toBe(13);
  });
});
