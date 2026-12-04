import { describe, expect, it } from "vitest";
import { panelPosition } from "../preview-position";

const viewport = { width: 1280, height: 800 };
const panel = { width: 336, height: 470 };

describe("panel position", () => {
  it("drops the panel below the anchor when it fits, keeping the full panel width", () => {
    const placement = panelPosition({ top: 280, bottom: 300, left: 500 }, viewport, panel);
    expect(placement).toEqual({ left: 500, top: 306, width: 336 });
  });

  it("flips the panel above the anchor near the bottom edge", () => {
    const placement = panelPosition({ top: 700, bottom: 716, left: 500 }, viewport, panel);
    expect(placement.top).toBe(700 - 6 - 470);
  });

  it("clamps the panel inside the left edge and clears the trigger sideways", () => {
    const placement = panelPosition({ top: 300, bottom: 320, left: 3, right: 3 }, viewport, panel);
    // the clamped box would cover the trigger, so it shifts beside it and
    // stays inside the right edge
    expect(placement.left).toBe(9);
    expect(placement.left + placement.width).toBeLessThanOrEqual(viewport.width - 8);
  });

  it("clamps the panel inside the right edge and clears the trigger sideways", () => {
    const placement = panelPosition({ top: 300, bottom: 320, left: 1270 }, viewport, panel);
    // the clamped box would cover the trigger, so it shifts to its left
    expect(placement.left).toBe(928);
  });

  it("narrows the panel to the wider side when neither side fits, keeping the trigger clear", () => {
    // QA's 320x568 case: the trigger sits mid-right and the full panel fits
    // neither side, so the panel narrows to the left room and hugs the inset
    const placement = panelPosition(
      { top: 275.39, bottom: 292.05, left: 188.78, right: 208.44 },
      { width: 320, height: 568 },
      { width: 212.44, height: 285.02 }
    );
    expect(placement.maxWidthCap).toBe(174.78);
    expect(placement.width).toBe(174.78);
    expect(placement.left).toBe(8);
    // the trigger's own x-range stays clear of the placed panel
    expect(placement.left + placement.width).toBeLessThanOrEqual(188.78 - 6 + 0.01);
  });

  it("shifts beside the trigger on a short viewport so the eye stays hit-testable", () => {
    // QA's 667x280 case: the clamped panel covers the eye's centre unless it
    // moves to the eye's side
    const placement = panelPosition(
      { top: 131.5, bottom: 148.1, left: 244.9, right: 261.6 },
      { width: 667, height: 280 },
      { width: 150.5, height: 207.578125 }
    );
    expect(placement.top).toBe(8);
    expect(placement.left).toBe(267.6);
    // the eye's own x-range stays clear of the placed panel
    expect(placement.left).toBeGreaterThan(261.6);
  });

  it("clamps the panel below the top edge when flipped above", () => {
    const placement = panelPosition({ top: 12, bottom: 24, left: 500 }, viewport, { width: 336, height: 900 });
    expect(placement.top).toBe(8);
  });

  it("clamps the top edge and keeps the width for an oversized panel", () => {
    const placement = panelPosition({ top: 100, bottom: 120, left: 500 }, { width: 667, height: 375 }, {
      width: 336,
      height: 900,
    });
    expect(placement.top).toBe(8);
    expect(placement.width).toBe(336);
  });

  it("keeps the panel width when the viewport fits it and shrinks it when it does not", () => {
    const fits = panelPosition({ top: 100, bottom: 120, left: 0 }, { width: 667, height: 375 }, panel);
    expect(fits.width).toBe(336);
    const shrunk = panelPosition({ top: 100, bottom: 120, left: 0 }, { width: 320, height: 568 }, panel);
    expect(shrunk.width).toBe(320 - 16);
    expect(shrunk.width).toBeLessThan(panel.width);
    const landscapePhone = panelPosition(
      { top: 100, bottom: 120, left: 0 },
      { width: 667, height: 375 },
      { width: 720, height: 470 }
    );
    expect(landscapePhone.width).toBe(667 - 16);
  });
});
