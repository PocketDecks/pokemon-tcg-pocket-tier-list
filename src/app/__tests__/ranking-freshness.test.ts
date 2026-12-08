import { describe, expect, it } from "vitest";
import { freshnessColor } from "../ranking-freshness";

const at = (iso: string) => new Date(iso).getTime();
const lastUpdated = new Date("2026-11-29T06:01:50.703Z");

describe("freshnessColor", () => {
  it("marks a ranking refreshed within two days as green", () => {
    expect(freshnessColor(lastUpdated, at("2026-11-30T06:01:50.703Z"))).toBe("var(--status-green)");
  });

  it("marks a ranking refreshed within seven days as orange", () => {
    expect(freshnessColor(lastUpdated, at("2026-12-04T06:01:50.703Z"))).toBe("var(--status-orange)");
  });

  it("marks a ranking older than seven days as red", () => {
    expect(freshnessColor(lastUpdated, at("2026-12-20T06:01:50.703Z"))).toBe("var(--status-red)");
  });

  it("treats the two-day boundary as still green", () => {
    expect(freshnessColor(lastUpdated, lastUpdated.getTime() + 2 * 24 * 3600 * 1000)).toBe(
      "var(--status-green)"
    );
  });

  it("treats just past two days as orange", () => {
    expect(freshnessColor(lastUpdated, lastUpdated.getTime() + 2 * 24 * 3600 * 1000 + 1)).toBe(
      "var(--status-orange)"
    );
  });
});
