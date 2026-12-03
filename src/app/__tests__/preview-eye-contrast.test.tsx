import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { themeTokens } from "../../styles/theme-tokens";
import CardPreviewEye from "../../components/CardPreviewEye";

const CHANNEL = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/;
const HEX = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;
const VAR = /^var\(--([a-z0-9-]+)\)$/i;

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

/** Resolves a declared value against one theme's tokens; jsdom does not
 * evaluate var(), so the guard resolves the tokens itself. */
const resolverFor = (theme: "dark" | "light") => {
  const tokens = themeTokens[theme] as Record<string, string>;
  return (value: string): string => {
    const token = VAR.exec(value.trim());
    if (!token) return value;
    const candidate = tokens[token[1]];
    if (candidate === undefined) throw new Error(`unknown token: ${value}`);
    return candidate;
  };
};

/** The background actually painted behind the element: walks up from the
 * element, compositing every non-transparent layer until an opaque one is
 * reached, with white as the last resort. */
const paintedBackground = (element: Element, resolve: (value: string) => string): string => {
  const layers: [number, number, number, number][] = [];
  let current: Element | null = element;
  while (current) {
    const raw = getComputedStyle(current).backgroundColor;
    if (raw && raw !== "" && raw !== "transparent" && raw !== "rgba(0, 0, 0, 0)") {
      const parsed = parse(resolve(raw));
      layers.push(parsed);
      if (parsed[3] === 1) break;
    }
    current = current.parentElement;
  }
  let background: [number, number, number] = [255, 255, 255];
  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const layer = layers[index];
    background = layer[3] === 1 ? [layer[0], layer[1], layer[2]] : blend(layer, background);
  }
  return `rgb(${Math.round(background[0])}, ${Math.round(background[1])}, ${Math.round(background[2])})`;
};

let mountedEye: HTMLElement | null = null;

const eyeButton = (): HTMLElement => {
  if (!mountedEye) throw new Error("render the eye first");
  return mountedEye;
};

const renderEye = (background: string) => {
  const view = render(
    <div style={{ backgroundColor: background }}>
      <CardPreviewEye image="https://x/y.webp" alt="c" linkRef={{ current: null }} />
    </div>
  );
  mountedEye = view.container.querySelector('[data-testid="card-preview-eye"]');
  expect(mountedEye).toBeTruthy();
  return view;
};

const eyeRatio = (theme: "dark" | "light"): number => {
  const resolve = resolverFor(theme);
  const colour = resolve(getComputedStyle(eyeButton()).color);
  return contrast(colour, paintedBackground(eyeButton(), resolve));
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
  // reads the eye's own computed colour and the background actually painted
  // behind it, not an assumed page background.
  it("styles the production eye with var(--text-muted) and no opacity reduction", () => {
    renderEye(themeTokens.dark.bg);
    const css = injectedDeclarations();
    expect(css).toContain("color: var(--text-muted)");
    expect(css).not.toMatch(/opacity: 0(\.\d+)?/);
    expect(getComputedStyle(eyeButton()).opacity).toBe("1");
    // the var must resolve to the tokens this file does the contrast math with
    expect(themeTokens.dark["text-muted"]).toBe("rgba(255, 255, 255, 0.64)");
    expect(themeTokens.light["text-muted"]).toBe("#5F5B52");
  });

  it.each([
    ["dark", themeTokens.dark.bg],
    ["light", themeTokens.light.bg],
  ] as const)("meets at least 3:1 against the %s background actually painted behind the eye", (theme, background) => {
    renderEye(background);
    expect(eyeRatio(theme)).toBeGreaterThanOrEqual(3);
  });

  it("fails when only the EyeButton background becomes var(--text-muted)", () => {
    renderEye(themeTokens.dark.bg);
    // the reproduced fault: the painted background equals the icon colour,
    // which collapses the contrast to 1:1 while colour and opacity stay intact
    eyeButton().style.backgroundColor = "var(--text-muted)";
    expect(eyeRatio("dark")).toBeLessThan(3);
  });

  it("documents why the previous white-82 styling failed on light", () => {
    // The reproduced finding: the light theme's white-82 is dark ink at 0.82
    // alpha, and the old 0.5 element opacity compounded it to 0.41 effective.
    expect(contrast("rgba(26, 26, 23, 0.41)", themeTokens.light.bg)).toBeLessThan(3);
  });
});
