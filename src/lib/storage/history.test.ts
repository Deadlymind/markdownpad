import { describe, expect, it } from "vitest";
import { outdated, type Reason, type Version } from "./history";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// Noon where this runs, so that a few hours back is still the same day.
const now = new Date(2026, 4, 20, 12).getTime();

const version = (age: number, name?: string, reason: Reason = "pause"): Version => ({ id: `v${age}${name ?? ""}`, doc: "d", at: now - age, title: "", content: String(age), reason, ...(name ? { name } : {}) });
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

  it("counts the days as the clock on the wall does", () => {
    const at = (day: number, hour: number) => now - new Date(2026, 4, day, hour).getTime();
    // Just after midnight and just before it are two days, wherever this runs.
    const ages = [at(18, 23), at(18, 1), at(17, 23), at(17, 0)];
    expect(left(ages.map((age) => version(age)))).toEqual([ages[0], ages[2]]);
  });

  it("would rather keep what was kept by hand, or comes from another tab", () => {
    const day = 3 * DAY;
    expect(left([version(day), version(day + HOUR, undefined, "asked"), version(day + 2 * HOUR, undefined, "asked"), version(day + 3 * HOUR, undefined, "before")])).toEqual([day + HOUR]);
    const [ten, twenty] = [5 * HOUR + 10 * MINUTE, 5 * HOUR + 20 * MINUTE];
    expect(left([version(ten), version(twenty, undefined, "elsewhere")])).toEqual([twenty]);
  });

  it("never lets go of a version with a name", () => {
    expect(outdated([version(400 * DAY, "Sent to the printer"), version(400 * DAY + HOUR), version(400 * DAY + 2 * HOUR)], now)).toHaveLength(1);
  });

  it("keeps no more than sixty without a name", () => {
    expect(left(Array.from({ length: 90 }, (_, index) => version(index * DAY)))).toHaveLength(60);
  });
});
