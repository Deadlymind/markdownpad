import { describe, expect, it } from "vitest";
import { ago, day } from "./when";

const now = new Date(2026, 4, 20, 12, 0).getTime();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe("ago", () => {
  it("goes from minutes to dates", () => {
    expect([10_000, 5 * MINUTE, 3 * HOUR, 26 * HOUR, 72 * HOUR].map((age) => ago(now - age, now, "en"))).toEqual(["just now", "5 minutes ago", "3 hours ago", "yesterday", "3 days ago"]);
    expect(ago(new Date(2026, 2, 3).getTime(), now, "en")).toBe("Mar 3");
    expect(ago(new Date(2024, 2, 3).getTime(), now, "de")).toBe("3. März 2024");
  });
});

describe("day", () => {
  it("counts days on the calendar, not hours", () => {
    expect(day(new Date(2026, 4, 20, 0, 1).getTime(), now, "en")).toBe("today");
    expect(day(new Date(2026, 4, 19, 23, 59).getTime(), now, "en")).toBe("yesterday");
    expect(day(new Date(2026, 4, 12).getTime(), now, "en")).toBe("Tuesday, May 12");
    expect(day(new Date(2024, 4, 12).getTime(), now, "en")).toBe("Sunday, May 12, 2024");
  });
});
