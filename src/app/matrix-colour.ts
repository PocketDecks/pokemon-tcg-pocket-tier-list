import { mixOklab, type MatrixScale } from "../styles/theme-tokens";

// Relative luminance (WCAG) of an sRGB hex, used to pick a readable ink for a
// populated cell instead of a fixed one.
const hexLuminance = (hex: string): number => {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16) / 255);
  const [r, g, b] = channels.map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Blends the matrix poles so 50% reads neutral and 75% or more reads fully favoured. */
export const matrixColourFor =
  (scale: MatrixScale) =>
  (winRate: number): string => {
    const t = Math.max(-1, Math.min(1, (winRate - 0.5) / 0.25));
    const pole = t >= 0 ? scale.favoured : scale.unfavoured;
    return mixOklab(scale.even, pole, Math.abs(t));
  };

/** A populated cell whose colour is a concrete hex flips ink once it turns pale. */
export const matrixInk = (scale: MatrixScale, colour: string | undefined): string => {
  if (!colour || !/^#[0-9a-f]{6}$/i.test(colour)) return scale.textOnDarkCell;
  return hexLuminance(colour) > 0.45 ? scale.textOnLightCell : scale.textOnDarkCell;
};
