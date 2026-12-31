import { describe, expect, it } from "vitest";
import { createDeckCode } from "../deck-code";
import golden from "../__fixtures__/deck-codes.json";

type GoldenEntry = [number[], number[], string];

const parseNumberArray = (value: unknown): number[] => {
  if (!Array.isArray(value)) throw new Error("Golden entry contains a non-array");
  const numbers: number[] = [];
  for (const item of value) {
    if (typeof item !== "number") throw new Error("Golden entry contains a non-number");
    numbers.push(item);
  }
  return numbers;
};

const parseGoldenEntry = (value: unknown): GoldenEntry => {
  if (!Array.isArray(value)) throw new Error("Golden entry is not an array");
  const [nrs, energyIds, expected] = value;
  if (typeof expected !== "string") throw new Error("Golden entry has no expected code");
  return [parseNumberArray(nrs), parseNumberArray(energyIds), expected];
};

describe("golden deck codes vs the corrected format", () => {
  Object.entries(golden).forEach(([slug, value]) => {
    const [nrs, energyIds, expected] = parseGoldenEntry(value);
    it(`reproduces ${slug}`, () => {
      expect(createDeckCode(nrs, energyIds)).toBe(expected);
    });
  });

  it("covers every deck in the current snapshot", () => {
    expect(Object.keys(golden)).toHaveLength(75);
  });
});
