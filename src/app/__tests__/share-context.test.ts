import { describe, expect, it, vi } from "vitest";
import { ALL_EXPANSIONS } from "../constants";
import { expansionCode, newestExpansion } from "../expansion-policy.mjs";
import { buildShareContextLine } from "../share-context";

vi.mock("../last-updated", () => ({
  LAST_UPDATED: new Date("2026-12-10T21:01:14.676Z"),
}));

describe("buildShareContextLine", () => {
  it("carries the active window label and the snapshot timestamp", () => {
    const t = (key: string) => (key === "window.10d" ? "10 Days" : "Last updated:");
    expect(buildShareContextLine(t, "en", "10d")).toBe(
      "10 Days · Last updated: 10 December 2026 at 21:01 UTC"
    );
  });

  it("localises the timestamp for the active language", () => {
    const t = (key: string) => (key === "window.all" ? "All Time" : "Last updated:");
    expect(buildShareContextLine(t, "de", "all")).toContain("Dezember 2026");
  });

  it("passes the newest expansion code to the all-time window label", () => {
    const newest = newestExpansion(ALL_EXPANSIONS);
    const expected = newest ? expansionCode(newest.id) : "";
    const t = vi.fn((key: string) => key);
    buildShareContextLine(t, "en", "all");
    expect(t).toHaveBeenCalledWith("window.all", { id: expected });
  });
});
