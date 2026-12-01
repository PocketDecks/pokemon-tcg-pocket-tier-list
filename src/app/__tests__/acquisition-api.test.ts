import { describe, expect, it } from "vitest";
import { loadAcquisition } from "../acquisition-api";

describe("acquisition subset loader", () => {
  it("loads the pinned fixture from the generated subset", async () => {
    const map = await loadAcquisition();
    expect(map["b4-103"]).toEqual({ pack: "Ruler of the Skies", packPoints: 500, tradeCost: 5000 });
    expect(Object.keys(map).length).toBeGreaterThan(4000);
  });

  it("returns an empty map for an id without acquisition data", async () => {
    const map = await loadAcquisition();
    expect(map["zz-999"]).toBeUndefined();
  });
});
