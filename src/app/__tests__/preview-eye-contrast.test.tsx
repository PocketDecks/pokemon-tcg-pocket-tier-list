import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { themeTokens } from "../../styles/theme-tokens";
import CardPreviewEye from "../../components/CardPreviewEye";

const CHANNEL = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/;
const HEX = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

const srgbLinear = (channel: number): number => {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

const luminance = (rgb: [number, number, number]): number =>
  0.2126 * srgbLinear(rgb[0]) + 0.7152 * srgbLinear(rgb[1]) + 0.0722 * srgbLinear(rgb[2]);

/** Blends an rgba foreground over an opaque background, channel by channel. */
const blend = (fg: [number, number, number, number], bg: [number, number, number]): [number, number, number] => {
  const alpha = fg[3];
  return [
    fg[0] * alpha + bg[0] * (1 - alpha),
    fg[1] * alpha + bg[1] * (1 - alpha),
    fg[2] * alpha + bg[2] * (1 - alpha),
  ];
};

const parse = (value: string): [number, number, number, number] => {
  const trimmed = value.trim();
  const hex = HEX.exec(trimmed);
  if (hex) return [parseInt(hex[1], 16), parseInt(hex[2], 16), parseInt(hex[3], 16), 1];
  const match = CHANNEL.exec(trimmed);
  if (!match) throw new Error(`not an rgba colour: ${value}`);
  return [Number(match[1]), Number(match[2]), Number(match[3]), match[4] === undefined ? 1 : Number(match[4])];
};

const contrast = (fgValue: string, bgValue: string): number => {
  const fg = parse(fgValue);
  const bg = parse(bgValue);
  const bgRgb: [number, number, number] = [bg[0], bg[1], bg[2]];
  const effective = fg[3] === 1 ? [fg[0], fg[1], fg[2]] : blend(fg, bgRgb);
  const fgLum = luminance(effective as [number, number, number]);
  const bgLum = luminance(bgRgb);
  return (Math.max(fgLum, bgLum) + 0.05) / (Math.min(fgLum, bgLum) + 0.05);
};

const injectedDeclarations = (): string => {
  const rules: string[] = [];
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (rule instanceof CSSStyleRule) rules.push(rule.style.cssText);
    }
  }
  return rules.join("\n");
};

describe("card preview eye idle contrast", () => {
  // The rendered eye must keep the muted token at opacity 1; the math below
  // resolves that token against whichever theme background is active.
  it("styles the production eye with var(--text-muted) and no opacity reduction", () => {
    render(<CardPreviewEye image="https://x/y.webp" alt="c" linkRef={{ current: null }} />);
    const css = injectedDeclarations();
    expect(css).toContain("color: var(--text-muted)");
    expect(css).not.toMatch(/opacity: 0(\.\d+)?/);
    // the var must resolve to the tokens this file does the contrast math with
    expect(themeTokens.dark["text-muted"]).toBe("rgba(255, 255, 255, 0.64)");
    expect(themeTokens.light["text-muted"]).toBe("#5F5B52");
  });

  it.each([
    ["dark", themeTokens.dark.bg],
    ["light", themeTokens.light.bg],
  ])("meets at least 3:1 on the %s page background, opacity included", (_theme, bg) => {
    const ratio = contrast(themeTokens[_theme as "dark" | "light"]["text-muted"], bg);
    expect(ratio).toBeGreaterThanOrEqual(3);
  });

  it("documents why the previous white-82 styling failed on light", () => {
    // The reproduced finding: the light theme's white-82 is dark ink at 0.82
    // alpha, and the old 0.5 element opacity compounded it to 0.41 effective.
    expect(contrast("rgba(26, 26, 23, 0.41)", themeTokens.light.bg)).toBeLessThan(3);
  });
});
