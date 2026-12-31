import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DeckHero from "../../pages/deck/DeckHero";
import {
  AlternativeSwap,
  MatchupContainer,
  MatchupLabel,
  SwapCount,
  SwapLabel,
  SwapSide,
} from "../../pages/deck/deck-page.styles";
import { themeTokens } from "../theme-tokens";
import type { ThemeName } from "../theme-tokens";

type Rgb = [number, number, number];

const resolveToken = (value: string, themeName: ThemeName): string => {
  const variable = value.match(/^var\(--([^)]+)\)$/);
  if (variable) {
    const theme = themeTokens[themeName] as Record<string, string>;
    const direct = theme[variable[1]];
    if (direct) return resolveToken(direct, themeName);
  }
  return value;
};

const parseRgb = (value: string): Rgb => {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    return [
      Number.parseInt(hex[1].slice(0, 2), 16),
      Number.parseInt(hex[1].slice(2, 4), 16),
      Number.parseInt(hex[1].slice(4, 6), 16),
    ];
  }
  const rgba = value.match(/^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)/i);
  if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])];
  throw new Error(`cannot parse colour ${value}`);
};

const composite = (fg: Rgb, alpha: number, bg: Rgb): Rgb => [
  fg[0] * alpha + bg[0] * (1 - alpha),
  fg[1] * alpha + bg[1] * (1 - alpha),
  fg[2] * alpha + bg[2] * (1 - alpha),
];

const luminance = (colour: Rgb): number => {
  const linear = colour.map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
};

const contrast = (fg: Rgb, alpha: number, bg: Rgb): number => {
  const a = luminance(composite(fg, alpha, bg));
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

const colourOf = (element: Element, themeName: ThemeName) => {
  const style = getComputedStyle(element);
  const resolved = resolveToken(style.color, themeName);
  const alphaMatch = resolved.match(/rgba?\(\s*[\d.]+,\s*[\d.]+,\s*[\d.]+,\s*([\d.]+)/);
  const rgb: Rgb = parseRgb(resolved);
  return {
    rgb,
    alpha: alphaMatch ? Number(alphaMatch[1]) : 1,
    opacity: Number(style.opacity),
  };
};

const isTransparent = (value: string): boolean => {
  if (value === "transparent") return true;
  const rgba = value.match(/^rgba\(\s*[\d.]+,\s*[\d.]+,\s*[\d.]+,\s*([\d.]+)\s*\)$/);
  return rgba !== null && Number(rgba[1]) === 0;
};

const renderedBackground = (element: Element, themeName: ThemeName): Rgb => {
  let node: Element | null = element;
  while (node) {
    const value = getComputedStyle(node).backgroundColor;
    if (!isTransparent(value)) return parseRgb(resolveToken(value, themeName));
    node = node.parentElement;
  }
  throw new Error("no painted background found in ancestor chain");
};

const ancestorOpacity = (element: Element): number => {
  let product = 1;
  let node: Element | null = element;
  while (node && node.nodeType === 1) {
    product *= Number(getComputedStyle(node).opacity);
    node = node.parentElement;
  }
  return product;
};

const assertReadable = (element: Element, themeName: ThemeName) => {
  const background = renderedBackground(element, themeName);
  const c = colourOf(element, themeName);
  const effectiveAlpha = c.alpha * ancestorOpacity(element);
  const fg = composite(c.rgb, effectiveAlpha, background);
  const ratio = contrast(fg, 1, background);
  expect(ratio).toBeGreaterThanOrEqual(4.5);
};

describe("rendered deck contrast", () => {
  it.each(["light", "dark"] as ThemeName[])("%s hero labels render readable text", (themeName) => {
    render(
      <div style={{ backgroundColor: themeTokens[themeName].bg }}>
        <DeckHero
          deck={{ name: "test-deck" }}
          tier={null}
          stats={[{ label: "Win Rate", value: "52%" }]}
        />
      </div>
    );
    assertReadable(screen.getByText("Win Rate"), themeName);
  });

  it.each(["light", "dark"] as ThemeName[])("%s matchup rates render readable text", (themeName) => {
    const wrap = (rate: number, text: string) => (
      <div style={{ backgroundColor: themeTokens[themeName]["surface-sunk"] }}>
        <MatchupContainer>
          <MatchupLabel $winRate={rate}>{text}</MatchupLabel>
        </MatchupContainer>
      </div>
    );
    const { rerender } = render(wrap(0.8, "80%"));
    assertReadable(screen.getByText("80%"), themeName);
    rerender(wrap(0.2, "20%"));
    assertReadable(screen.getByText("20%"), themeName);
  });

  it.each(["light", "dark"] as ThemeName[])("%s swap counts render readable text", (themeName) => {
    const wrap = (out: boolean) => (
      <div style={{ backgroundColor: themeTokens[themeName]["surface-sunk"] }}>
        <AlternativeSwap>
          <SwapSide $out={out}>
            <SwapLabel>
              <SwapCount $out={out}>{out ? "-1" : "+1"}</SwapCount>
            </SwapLabel>
          </SwapSide>
        </AlternativeSwap>
      </div>
    );
    const { rerender } = render(wrap(false));
    assertReadable(screen.getByText("+1"), themeName);
    rerender(wrap(true));
    assertReadable(screen.getByText("-1"), themeName);
  });
});
