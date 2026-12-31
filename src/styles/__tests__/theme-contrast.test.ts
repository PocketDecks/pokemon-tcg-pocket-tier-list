import { describe, expect, it } from "vitest";
import { chartChrome, themeTokens } from "../theme-tokens";
import type { ThemeName } from "../theme-tokens";

type Rgb = [number, number, number];

interface ParsedColour {
  rgb: Rgb;
  alpha: number;
}

const parseColour = (value: string): ParsedColour => {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    return {
      rgb: [
        Number.parseInt(hex[1].slice(0, 2), 16),
        Number.parseInt(hex[1].slice(2, 4), 16),
        Number.parseInt(hex[1].slice(4, 6), 16),
      ],
      alpha: 1,
    };
  }
  const rgba = value.match(/^rgba\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)\s*\)$/i);
  if (rgba) return { rgb: [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])], alpha: Number(rgba[4]) };
  throw new Error(`Contrast test cannot parse colour: ${value}`);
};

const composite = (foreground: string, background: string): Rgb => {
  const fg = parseColour(foreground);
  const bg = parseColour(background);
  return [
    fg.rgb[0] * fg.alpha + bg.rgb[0] * (1 - fg.alpha),
    fg.rgb[1] * fg.alpha + bg.rgb[1] * (1 - fg.alpha),
    fg.rgb[2] * fg.alpha + bg.rgb[2] * (1 - fg.alpha),
  ];
};

const luminance = (colour: Rgb): number => {
  const channels = colour.map((channel) => channel / 255);
  const linear = channels.map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
};

const contrast = (foreground: string, background: string): number => {
  const foregroundLuminance = luminance(composite(foreground, background));
  const backgroundLuminance = luminance(parseColour(background).rgb);
  return (
    (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
    (Math.min(foregroundLuminance, backgroundLuminance) + 0.05)
  );
};

describe("theme contrast", () => {
  it.each(["dark", "light"] as ThemeName[])('%s meets the text contrast contract', (themeName) => {
    const theme = themeTokens[themeName];
    for (const background of [theme.bg, theme.surface, theme["surface-sunk"]]) {
      expect(contrast(theme.text, background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme["text-muted"], background)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(theme["text-subtle"], theme.bg)).toBeGreaterThanOrEqual(3);
  });

  it.each(["dark", "light"] as ThemeName[])('%s meets the accent and control contrast contract', (themeName) => {
    const theme = themeTokens[themeName];
    for (const tierText of [theme["s-text"], theme["a-text"], theme["f-text"]]) {
      expect(contrast(tierText, theme.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tierText, theme.surface)).toBeGreaterThanOrEqual(4.5);
    }
    for (const fill of [theme.s, theme.a, theme.b, theme.c, theme.d, theme.f]) {
      expect(contrast(theme["on-accent"], fill)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(theme.focus, theme.bg)).toBeGreaterThanOrEqual(3);
    expect(contrast(theme.focus, theme.surface)).toBeGreaterThanOrEqual(3);
    expect(contrast(theme["line-strong"], theme.bg)).toBeGreaterThanOrEqual(1.5);
    expect(contrast(theme["input-border"], theme.bg)).toBeGreaterThanOrEqual(3);
  });

  it.each(["dark", "light"] as ThemeName[])('%s meets the energy icon ring contract', (themeName) => {
    const theme = themeTokens[themeName];
    for (const background of [theme.bg, theme.surface]) {
      expect(contrast(theme["energy-ring"], background)).toBeGreaterThanOrEqual(themeName === "dark" ? 3 : 1.5);
    }
  });

  it.each(["dark", "light"] as ThemeName[])('%s meets the link contrast contract', (themeName) => {
    const theme = themeTokens[themeName];
    for (const background of [theme.bg, theme.surface]) {
      expect(contrast(theme.link, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the light chart tick readable on the page and the tooltip card", () => {
    const theme = themeTokens.light;
    for (const background of ["#FFFFFF", theme.bg, theme.surface]) {
      expect(contrast(chartChrome.light.tick, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(["dark", "light"] as ThemeName[])('%s meets the badge chip contrast contract', (themeName) => {
    const theme = themeTokens[themeName];
    for (const ink of [theme["status-up"], theme["status-down"], theme.text]) {
      expect(contrast(ink, theme["badge-bg"])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("light deck hero stat labels clear 4.5:1 on their panel and page backgrounds", () => {
    const theme = themeTokens.light;
    for (const background of [theme["surface-sunk"], theme.bg, theme.surface]) {
      expect(contrast(theme["text-muted"], background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("light positive swap count clears 4.5:1 on its panel and page backgrounds", () => {
    const theme = themeTokens.light;
    for (const background of [theme["surface-sunk"], theme.bg, theme.surface]) {
      expect(contrast(theme["status-up-text"], background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("light matchup text tokens clear 4.5:1 on the matchup panel", () => {
    const theme = themeTokens.light;
    for (const ink of [theme["f-text"], theme["s-text"]]) {
      expect(contrast(ink, theme["surface-sunk"])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(["dark", "light"] as ThemeName[])('%s positive swap text clears 4.5:1 on the badge background', (themeName) => {
    const theme = themeTokens[themeName];
    expect(contrast(theme["status-up-text"], theme["badge-bg"])).toBeGreaterThanOrEqual(4.5);
  });
});
