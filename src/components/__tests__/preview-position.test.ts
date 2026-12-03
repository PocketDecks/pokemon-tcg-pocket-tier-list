import { describe, expect, it } from "vitest";
import { panelPosition } from "../preview-position";

const viewport = { width: 1280, height: 800 };
const panel = { width: 336, height: 470 };

describe("panel position", () => {
  it("drops the panel below the anchor when it fits", () => {
    const placement = panelPosition({ top: 280, bottom: 300, left: 500 }, viewport, panel);
    expect(placement).toEqual({ left: 500, top: 306 });
  });

  it("flips the panel above the anchor near the bottom edge", () => {
    const placement = panelPosition({ top: 700, bottom: 716, left: 500 }, viewport, panel);
    expect(placement.top).toBe(700 - 6 - 470);
  });

  it("clamps the panel inside the left edge", () => {
    const placement = panelPosition({ top: 300, bottom: 320, left: 3 }, viewport, panel);
    expect(placement.left).toBe(8);
  });

  it("clamps the panel inside the right edge", () => {
    const placement = panelPosition({ top: 300, bottom: 320, left: 1270 }, viewport, panel);
    expect(placement.left).toBe(1280 - 8 - 336);
  });

  it("clamps the panel below the top edge when flipped above", () => {
    const placement = panelPosition({ top: 12, bottom: 24, left: 500 }, viewport, { width: 336, height: 900 });
    expect(placement.top).toBe(8);
  });

  it("clamps an oversized panel to the visible viewport height", () => {
    const placement = panelPosition({ top: 100, bottom: 120, left: 500 }, { width: 667, height: 375 }, {
      width: 336,
      height: 900,
    });
    expect(placement.top).toBe(8);
  });

  it("shrinks the panel width inside a narrow viewport", () => {
    const placement = panelPosition({ top: 100, bottom: 120, left: 0 }, { width: 667, height: 375 }, panel);
    expect(placement.left).toBe(8);
  });
});
