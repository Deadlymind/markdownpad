import { describe, expect, it } from "vitest";
import { along, lastBelow } from "./sync";

describe("lastBelow", () => {
  it("finds the entry a value belongs to", () => {
    const tops = [0, 30, 60, 90];
    expect([-5, 0, 29, 30, 75, 400].map((value) => lastBelow(tops, value))).toEqual([0, 0, 0, 1, 2, 3]);
  });
});

describe("along", () => {
  const points = [
    { from: 0, to: 10 },
    { from: 10, to: 20 },
    { from: 12, to: 120 },
  ];

  it("goes evenly from one point to the next", () => {
    expect(along(points, 5)).toBe(15);
    expect(along(points, 11)).toBe(70);
  });

  it("stops at both ends", () => {
    expect(along(points, -3)).toBe(10);
    expect(along(points, 99)).toBe(120);
    expect(along([{ from: 4, to: 7 }], 99)).toBe(7);
    expect(along([], 3)).toBe(0);
  });
});
