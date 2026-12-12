import { describe, expect, it } from "vitest";
import { matrixScale } from "../../styles/theme-tokens";
import { matrixColourFor, matrixInk } from "../matrix-colour";

const scale = matrixScale.dark;
const colourFor = matrixColourFor(scale);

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

  it("keeps the pale ink on a saturated light-theme fill", () => {
    const light = matrixScale.light;

    expect(matrixInk(light, matrixColourFor(light)(0.9))).toBe(light.textOnDarkCell);
  });

  it("falls back to dark ink when the colour is not a concrete hex", () => {
    expect(matrixInk(scale, undefined)).toBe(scale.textOnDarkCell);
    expect(matrixInk(scale, "var(--main)")).toBe(scale.textOnDarkCell);
  });
});
