import { describe, expect, it } from "vitest";
import { matrixInkHex, matrixScale } from "../../styles/theme-tokens";
import { matrixColourFor, matrixInk } from "../matrix-colour";

const scale = matrixScale.dark;
const colourFor = matrixColourFor(scale);

const luminance = (hex: string): number => {
  const value = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(value.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (foreground: string, background: string): number => {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
};

const resolvedInk = (ink: string): string => (ink.startsWith("#") ? ink : matrixInkHex[ink]);

describe("matrixColourFor", () => {
  it("reads neutral at an even rate and the full pole past 75%", () => {
    expect(colourFor(0.5)).toBe(scale.even);
    expect(colourFor(0.75)).toBe(scale.favoured);
    expect(colourFor(0.25)).toBe(scale.unfavoured);
  });

  it("clamps rates outside the 25% to 75% band", () => {
    expect(colourFor(0.9)).toBe(scale.favoured);
    expect(colourFor(0.1)).toBe(scale.unfavoured);
  });

  it("moves off neutral between the middle and a pole", () => {
    expect(colourFor(0.625)).not.toBe(scale.even);
    expect(colourFor(0.625)).not.toBe(scale.favoured);
    expect(colourFor(0.375)).not.toBe(scale.unfavoured);
    // A flat neutral fill across the whole unfavoured half would still pass
    // the endpoint checks above; the midpoint must sit between the pole and
    // neutral, matching neither.
    expect(colourFor(0.375)).not.toBe(scale.even);
  });
});

describe("matrixInk", () => {
  it("keeps dark ink on a saturated cell and flips on a pale one", () => {
    expect(matrixInk(scale, scale.favoured)).toBe(scale.textOnDarkCell);
    expect(matrixInk(scale, "#f0efec")).toBe(scale.textOnLightCell);
  });

  it("chooses the higher-contrast ink on a pale light-theme fill", () => {
    const light = matrixScale.light;
    const fill = matrixColourFor(light)(0.625);

    expect(matrixInk(light, fill)).toBe(light.textOnLightCell);
  });

  it("keeps the higher-contrast ink on a saturated light-theme fill", () => {
    const light = matrixScale.light;
    const fill = matrixColourFor(light)(0.9);
    const chosen = resolvedInk(matrixInk(light, fill));
    const candidates = [light.textOnDarkCell, light.textOnLightCell].map(resolvedInk);

    expect(candidates).toContain(chosen);
    expect(contrast(chosen, fill)).toBe(Math.max(...candidates.map((ink) => contrast(ink, fill))));
  });

  it("falls back to dark ink when the colour is not a concrete hex", () => {
    expect(matrixInk(scale, undefined)).toBe(scale.textOnDarkCell);
    expect(matrixInk(scale, "var(--main)")).toBe(scale.textOnDarkCell);
  });
});

describe("light-theme matrix contrast", () => {
  const light = matrixScale.light;
  const colourForLight = matrixColourFor(light);

  it.each([
    ["favoured pole", colourForLight(0.75)],
    ["unfavoured pole", colourForLight(0.25)],
    ["neutral fill", light.even],
    ["intermediate rate", colourForLight(0.625)],
  ])("keeps small text at 4.5:1 on the %s", (_case, fill) => {
    const ink = resolvedInk(matrixInk(light, fill));

    expect(contrast(ink, fill)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("matrix ramp contrast", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`keeps small text at 4.5:1 across every sampled ${theme}-theme rate`, () => {
      const scale = matrixScale[theme];
      const colourFor = matrixColourFor(scale);
      const failures: string[] = [];

      for (let step = 0; step <= 1000; step += 1) {
        const rate = step / 1000;
        const fill = colourFor(rate);
        const ink = resolvedInk(matrixInk(scale, fill));
        const ratio = contrast(ink, fill);

        if (ratio < 4.5) failures.push(`${rate.toFixed(3)} ${fill} ${ink} ${ratio.toFixed(3)}:1`);
      }

      expect(failures).toEqual([]);
    });
  }
});
