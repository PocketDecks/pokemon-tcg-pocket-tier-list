import { describe, expect, it, vi, afterEach } from "vitest";
import {
  DRAW_BOUNDS,
  RANGE,
  drawCta,
  drawForRouteVisit,
  drawIn,
  drawMessage,
  resetPageDraw,
} from "../adblock-draw";
import type { Random32 } from "../adblock-draw";

const sequence = (values: number[]): Random32 => {
  let index = 0;
  return () => {
    const value = values[Math.min(index, values.length - 1)];
    index += 1;
    return value;
  };
};

afterEach(() => {
  resetPageDraw();
  vi.restoreAllMocks();
});

describe("adblock draw probabilities", () => {
  it("sums the five CTA ranges to exactly one", () => {
    const widths = Object.values(DRAW_BOUNDS).map(([start, end]) => end - start);
    expect(widths.reduce((sum, width) => sum + width, 0)).toBe(RANGE);
    const [shinyStart, shinyEnd] = DRAW_BOUNDS.shiny;
    expect(shinyStart).toBe(0);
    expect(shinyEnd - shinyStart).toBe(RANGE / 4096);
    expect((shinyEnd - shinyStart) / RANGE).toBe(1 / 4096);
    const [, p1End] = DRAW_BOUNDS.placeholder1;
    expect((p1End - shinyEnd) / RANGE).toBe(1 / 25);
    const [, p2End] = DRAW_BOUNDS.placeholder2;
    expect((p2End - p1End) / RANGE).toBe(1 / 25);
    const [, shareEnd] = DRAW_BOUNDS.share;
    expect((shareEnd - p2End) / RANGE).toBe(94_183 / 204_800);
    const [, kofiEnd] = DRAW_BOUNDS.kofi;
    expect((kofiEnd - shareEnd) / RANGE).toBe(94_183 / 204_800);
  });

  it.each([
    [0, "shiny"],
    [RANGE / 4096 - 1, "shiny"],
    [RANGE / 4096, "placeholder1"],
    [RANGE / 4096 + RANGE / 25 - 1, "placeholder1"],
    [RANGE / 4096 + RANGE / 25, "placeholder2"],
    [RANGE / 4096 + 2 * (RANGE / 25) - 1, "placeholder2"],
    [RANGE / 4096 + 2 * (RANGE / 25), "share"],
    [RANGE / 4096 + 2 * (RANGE / 25) + 94_183 - 1, "share"],
    [RANGE / 4096 + 2 * (RANGE / 25) + 94_183, "kofi"],
    [RANGE - 1, "kofi"],
  ])("maps range value %i to %s", (value, expected) => {
    expect(drawCta(sequence([value]))).toBe(expected);
  });

  it("draws the message uniformly over four slots", () => {
    expect(drawMessage(sequence([0]))).toBe(0);
    expect(drawMessage(sequence([1]))).toBe(1);
    expect(drawMessage(sequence([2]))).toBe(2);
    expect(drawMessage(sequence([3]))).toBe(3);
  });

  it("rejects out-of-range draws instead of taking modulo bias", () => {
    // for bound 5 the last value of the 32-bit space lies outside the rejection
    // limit (2^32 % 5 = 1), so it is discarded and the next draw is used. The
    // fallback draw 1 differs from the biased shortcut (4294967295 % 5 = 0) and
    // from a rejection that never falls back, so the assertion can only pass
    // on a genuine discard-and-redraw
    expect(drawIn(5, sequence([4_294_967_295, 1]))).toBe(1);
    expect(drawIn(204_800, sequence([4_294_967_295, 49]))).toBe(49);
  });

  it("keeps one draw stable across rerenders and redraws only after a page reset", () => {
    resetPageDraw();
    const first = drawForRouteVisit("/tier-list/", sequence([2, 60]));
    expect(first).toEqual({ message: 2, cta: "placeholder1" });
    const again = drawForRouteVisit("/tier-list/", sequence([0, 0]));
    expect(again).toBe(first); // same object: stable during rerenders
    resetPageDraw();
    const nextVisit = drawForRouteVisit("/tier-list/", sequence([3, 60]));
    expect(nextVisit).toEqual({ message: 3, cta: "placeholder1" });
  });

  it("persists nothing: the draw never touches storage", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const getItem = vi.spyOn(Storage.prototype, "getItem");
    resetPageDraw();
    drawForRouteVisit("/tier-list/", sequence([0, 0]));
    expect(setItem).not.toHaveBeenCalled();
    expect(getItem).not.toHaveBeenCalled();
  });
});
