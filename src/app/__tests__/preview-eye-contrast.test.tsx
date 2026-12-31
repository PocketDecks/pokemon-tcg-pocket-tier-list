import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { themeTokens } from "../../styles/theme-tokens";
import CardPreviewEye from "../../components/CardPreviewEye";
import { isStyleRule } from "../../test-utils/css-rules";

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
  if (hex) return [Number.parseInt(hex[1], 16), Number.parseInt(hex[2], 16), Number.parseInt(hex[3], 16), 1];
  const match = CHANNEL.exec(trimmed);
  if (!match) throw new Error(`not an rgba colour: ${value}`);
  return [Number(match[1]), Number(match[2]), Number(match[3]), match[4] === undefined ? 1 : Number(match[4])];
};

const contrast = (fgValue: string, bgValue: string): number => {
  const fg = parse(fgValue);
  const bg = parse(bgValue);
  const bgRgb: [number, number, number] = [bg[0], bg[1], bg[2]];
  const effective: [number, number, number] =
    fg[3] === 1 ? [fg[0], fg[1], fg[2]] : blend(fg, bgRgb);
  const fgLum = luminance(effective);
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

/** The background a rule block paints, if any. jsdom cannot compute a
 * `background: var(--x)` shorthand, so the guard reads the declared value
 * itself: a production declaration that paints the eye must count even when
 * the browser-side computed style cannot resolve it. */
const declaredBackground = (element: Element, resolve: (value: string) => string): string | null => {
  // the cascade: stylesheet declarations first, the element's inline style
  // last, so the backward walk resolves exactly what the element paints —
  // an inline declaration always outranks a stylesheet one, and an earlier
  // stylesheet rule must never shadow a later matching one
  const values: string[] = [];
  const css = [...document.querySelectorAll("style")].map((style) => style.textContent ?? "").join("\n");
  for (const block of css.split("}")) {
    const [selectorText, body] = block.split("{");
    if (body === undefined) continue;
    const matchesElement = selectorText.split(",").some((selector) => {
      try {
        return element.matches(selector.trim());
      } catch {
        return false;
      }
    });
    if (!matchesElement) continue;
    for (const match of body.matchAll(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/gi)) {
      values.push(match[1].trim());
    }
  }
  const inline = element.getAttribute("style") ?? "";
  for (const match of inline.matchAll(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/gi)) {
    values.push(match[1].trim());
  }
  for (let index = values.length - 1; index >= 0; index -= 1) {
    const value = values[index].trim();
    if (value === "none" || value === "transparent" || value === "") continue;
    const colour = /(?:var\(--[a-z0-9-]+\)|#[0-9a-f]{3,8}|rgba?\([^)]*\))/i.exec(value);
    if (!colour) continue;
    return resolve(colour[0]);
  }
  return null;
};

/** The background actually painted behind the element: walks up from the
 * element, compositing every non-transparent layer until an opaque one is
 * reached, with white as the last resort. */
const paintedBackground = (element: Element, resolve: (value: string) => string): string => {
  const layers: [number, number, number, number][] = [];
  let current: Element | null = element;
  while (current) {
    const declared = declaredBackground(current, resolve);
    const raw = declared ?? getComputedStyle(current).backgroundColor;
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

/** Every opacity declaration on the glyph's own paint chain: the eye button,
 * its SVG and each ancestor. A contrast ratio means nothing if any layer in
 * that chain is transparent, so the ratio claims are qualified by this. */
const glyphPaintChain = (element: Element): number[] => {
  const values: number[] = [];
  const collect = (el: Element): void => {
    const computed = getComputedStyle(el).opacity;
    if (computed !== "" && computed !== "1") values.push(Number(computed));
    const styleOpacity = el.getAttribute("style")?.match(/opacity\s*:\s*([\d.]+)/i);
    if (styleOpacity) values.push(Number(styleOpacity[1]));
  };
  collect(element);
  const svg = element.querySelector("svg");
  if (svg) collect(svg);
  // a shape can vanish without touching any element opacity: stroke and fill
  // each carry their own paint opacity, so the glyph's own geometry is read too
  for (const shape of svg ? [...svg.querySelectorAll("*")] : []) {
    const style = getComputedStyle(shape);
    if (style.stroke && style.stroke !== "none") {
      const strokeOpacity = Number(style.strokeOpacity);
      if (Number.isFinite(strokeOpacity) && strokeOpacity < 1) values.push(strokeOpacity);
    }
    if (style.fill && style.fill !== "none") {
      const fillOpacity = Number(style.fillOpacity);
      if (Number.isFinite(fillOpacity) && fillOpacity < 1) values.push(fillOpacity);
    }
  }
  let current: Element | null = element;
  while (current) {
    collect(current);
    current = current.parentElement;
  }
  return values;
};

/** The colour the glyph actually paints: every stroke and fill in the icon
 * inherits through `currentColor`, so the SVG's own computed colour is the
 * painted one. Reading the button instead would keep passing while an
 * SVG-level colour repainted the outline and pupil invisible. */
const glyphColour = (resolve: (value: string) => string): string => {
  const svg = eyeButton().querySelector("svg");
  if (!svg) throw new Error("the eye has no glyph");
  return resolve(getComputedStyle(svg).color);
};

const eyeRatio = (theme: "dark" | "light"): number => {
  const resolve = resolverFor(theme);
  const colour = glyphColour(resolve);
  // the ratio is only meaningful for a fully painted glyph: any sub-1 opacity
  // on the paint chain fails the claim outright
  expect(glyphPaintChain(eyeButton())).toEqual([]);
  return contrast(colour, paintedBackground(eyeButton(), resolve));
};

const injectedDeclarations = (): string => {
  const rules: string[] = [];
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (isStyleRule(rule)) rules.push(rule.style.cssText);
    }
  }
  return rules.join("\n");
};

describe("card preview eye idle contrast", () => {
  // The rendered eye must keep the muted token at opacity 1; the math below
  // reads the eye's own computed colour and the background actually painted
  // behind it, not an assumed page background.
  it("styles the production eye with a muted token and no opacity reduction", () => {
    renderEye(themeTokens.dark.bg);
    const css = injectedDeclarations();
    // the rule may name any token whose value still clears 3:1 below; pinning
    // the historical token value here would reject a higher-contrast palette
    expect(css).toMatch(/color: var\(--/);
    expect(css).not.toMatch(/opacity: 0(\.\d+)?/);
    expect(getComputedStyle(eyeButton()).opacity).toBe("1");
  });

  it.each([
    ["dark", themeTokens.dark.bg],
    ["light", themeTokens.light.bg],
  ] as const)("meets at least 3:1 against the %s background actually painted behind the eye", (theme, background) => {
    renderEye(background);
    expect(eyeRatio(theme)).toBeGreaterThanOrEqual(3);
  });

  it("fails when the production eye rule paints its own background", () => {
    renderEye(themeTokens.dark.bg);
    expect(eyeRatio("dark")).toBeGreaterThanOrEqual(3);
    // the supplied fault arrives through the stylesheet, in the same shorthand
    // form as the production declaration, not as an inline longhand
    const fault = document.createElement("style");
    fault.textContent = '[data-testid="card-preview-eye"] { background: var(--text-muted); }';
    document.head.append(fault);
    try {
      expect(eyeRatio("dark")).toBeLessThan(3);
    } finally {
      fault.remove();
    }
  });

  it("fails when only the glyph is painted in the background colour", () => {
    renderEye(themeTokens.dark.bg);
    expect(eyeRatio("dark")).toBeGreaterThanOrEqual(3);
    // the fault changes nothing but the glyph's own paint colour: the button's
    // colour, background and opacity chain stay intact, so only a check that
    // reads the painted glyph can see it
    const svg = eyeButton().querySelector("svg");
    expect(svg).toBeTruthy();
    if (!svg) throw new Error("missing glyph");
    svg.setAttribute("style", `color: ${themeTokens.dark.bg}`);
    expect(eyeRatio("dark")).toBeLessThan(3);
  });

  it("documents why the previous white-82 styling failed on light", () => {
    // The reproduced finding: the light theme's white-82 is dark ink at 0.82
    // alpha, and the old 0.5 element opacity compounded it to 0.41 effective.
    expect(contrast("rgba(26, 26, 23, 0.41)", themeTokens.light.bg)).toBeLessThan(3);
  });

  it("rejects a glyph whose own stroke and fill paint are transparent", () => {
    renderEye(themeTokens.dark.bg);
    expect(eyeRatio("dark")).toBeGreaterThanOrEqual(3);
    // the fault leaves the SVG colour, the button opacity and the SVG opacity
    // exactly as they were, and hides the outline and pupil in their own paint
    // opacity: only a guard that reads the shapes can see it
    const fault = document.createElement("style");
    fault.textContent =
      '[data-testid="card-preview-eye"] svg * { stroke-opacity: 0; fill-opacity: 0; }';
    document.head.append(fault);
    try {
      expect(() => eyeRatio("dark")).toThrow();
    } finally {
      fault.remove();
    }
  });

  it("rejects an invisible glyph even when its colour ratio would pass", () => {
    renderEye(themeTokens.dark.bg);
    expect(eyeRatio("dark")).toBeGreaterThanOrEqual(3);
    // the supplied fault hides the glyph entirely: the ratio math would still
    // pass on the declared colour, so the paint-chain guard must catch it
    const fault = document.createElement("style");
    fault.textContent = '[data-testid="card-preview-eye"] svg { opacity: 0; }';
    document.head.append(fault);
    try {
      expect(() => eyeRatio("dark")).toThrow();
    } finally {
      fault.remove();
    }
  });
});
