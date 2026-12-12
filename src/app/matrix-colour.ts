import { matrixInkHex, mixOklab, type MatrixScale } from "../styles/theme-tokens";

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

const inkHex = (value: string): string | null =>
  /^#[0-9a-f]{6}$/i.test(value) ? value : (matrixInkHex[value] ?? null);

const contrastRatio = (left: number, right: number): number => {
  const lighter = Math.max(left, right);
  const darker = Math.min(left, right);
  return (lighter + 0.05) / (darker + 0.05);
};

/** Picks whichever theme ink stays readable on the cell's own fill. */
export const matrixInk = (scale: MatrixScale, colour: string | undefined): string => {
  if (!colour || !/^#[0-9a-f]{6}$/i.test(colour)) return scale.textOnDarkCell;
  const fill = hexLuminance(colour);
  const darkInk = inkHex(scale.textOnDarkCell);
  const lightInk = inkHex(scale.textOnLightCell);
  if (darkInk === null || lightInk === null) return scale.textOnDarkCell;
  return contrastRatio(fill, hexLuminance(lightInk)) >= contrastRatio(fill, hexLuminance(darkInk))
    ? scale.textOnLightCell
    : scale.textOnDarkCell;
};
