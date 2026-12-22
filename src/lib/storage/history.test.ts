import { describe, expect, it } from "vitest";
import { outdated, type Version } from "./history";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// Noon, so that a few hours back is still the same day.
const now = Date.UTC(2026, 4, 20, 12);

const version = (age: number, name?: string): Version => ({ id: `v${age}${name ?? ""}`, doc: "d", at: now - age, title: "", content: String(age), reason: "pause", ...(name ? { name } : {}) });
const left = (versions: Version[]) => {
  const gone = new Set(outdated(versions, now));
  return versions.filter((one) => !gone.has(one)).map(({ at }) => now - at);
};

describe("outdated", () => {
  it("keeps everything of the last hour", () => {
    const ages = [0, 1, 2, 10, 45, 59].map((minutes) => minutes * MINUTE);
    expect(left(ages.map((age) => version(age)))).toEqual(ages);
  });

  it("keeps the last version of every hour, then of every day", () => {
    const hours = [2 * HOUR + 10 * MINUTE, 2 * HOUR + 50 * MINUTE, 5 * HOUR + MINUTE];
    const days = [2 * DAY + HOUR, 2 * DAY + 5 * HOUR, 9 * DAY];
    expect(left([...hours, ...days].map((age) => version(age)))).toEqual([hours[0], hours[2], days[0], days[2]]);
  });

  it("never lets go of a version with a name", () => {
    expect(outdated([version(400 * DAY, "Sent to the printer"), version(400 * DAY + HOUR), version(400 * DAY + 2 * HOUR)], now)).toHaveLength(1);
  });

  it("keeps no more than sixty without a name", () => {
    expect(left(Array.from({ length: 90 }, (_, index) => version(index * DAY)))).toHaveLength(60);
  });
});
