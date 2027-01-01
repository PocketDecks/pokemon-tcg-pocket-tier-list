import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { useActiveUI, useConsent, usePolicyResolution, useSaveConsents } from "@c15t/react";
import type { ClassNameStyle } from "@c15t/ui/theme";
import type { ReactNode } from "react";
import { ThemeProvider, useTheme } from "../../contexts/ThemeContext";
import { themeTokens } from "../../styles/theme-tokens";
import { consentTheme } from "../consent-theme";
import ConsentProvider from "../ConsentProvider";
import { rows } from "./region-matrix";
import type { gtag as GtagFn } from "@c15t/integrations/google-tag";
type GoogleTagActual = { gtag: typeof GtagFn };

vi.mock("@c15t/integrations/google-tag", async (importOriginal) => {
  const actual = await importOriginal<GoogleTagActual>();
  return {
    ...actual,
    gtag: (options: Parameters<typeof actual.gtag>[0]) => ({
      ...actual.gtag(options),
      id: `gtag-${crypto.randomUUID()}`,
    }),
  };
});

type DataLayerEntry = ArrayLike<unknown>;

const originalResolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;

const clearCookies = () => {
  for (const entry of document.cookie.split(";")) {
    const name = entry.split("=")[0]?.trim();
    if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  }
};

const stubTimeZone = (timeZone: string | null) => {
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (
    this: Intl.DateTimeFormat
  ) {
    if (timeZone === null) throw new RangeError("time zone unavailable");
    return { ...originalResolvedOptions.call(this), timeZone };
  });
};

const stubGpc = (value: boolean) => {
  Object.defineProperty(window.navigator, "globalPrivacyControl", {
    configurable: true,
    value,
  });
};

const restoreGpc = () => {
  Reflect.deleteProperty(window.navigator, "globalPrivacyControl");
};

const gpcMatrix = [false, true].flatMap((gpc) => rows.map((row) => ({ ...row, gpc })));

const isDataLayerEntry = (value: unknown): value is DataLayerEntry =>
  typeof value === "object" && value !== null && "length" in value && typeof value.length === "number";

const dataLayer = (): DataLayerEntry[] =>
  (window.dataLayer ?? []).filter(isDataLayerEntry);

const consentCommands = (): unknown[][] =>
  dataLayer()
    .map((entry) => Array.from(entry))
    .filter((entry) => entry[0] === "consent");

const recordOf = (value: unknown): Record<string, string> | undefined => {
  if (typeof value !== "object" || value === null) return undefined;
  const record: Record<string, string> = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item !== "string") return undefined;
    record[key] = item;
  }
  return record;
};

const lastConsentParams = (): Record<string, string> | undefined =>
  recordOf(consentCommands().at(-1)?.[2]);

const firstDefaultParams = (): Record<string, string> | undefined =>
  recordOf(consentCommands().find((entry) => entry[1] === "default")?.[2]);

const loadProvider = async () => {
  vi.resetModules();
  const { ThemeProvider: FreshThemeProvider } = await import("../../contexts/ThemeContext");
  const module = await import("../ConsentProvider");
  const FreshConsentProvider = module.default;
  return function FreshConsentWrapper({ children }: { children: ReactNode }) {
    return (
      <FreshThemeProvider>
        <FreshConsentProvider>{children}</FreshConsentProvider>
      </FreshThemeProvider>
    );
  };
};

describe("ConsentProvider region policy", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    });
    clearCookies();
    localStorage.clear();
    Reflect.deleteProperty(window, "dataLayer");
    Reflect.deleteProperty(window, "gtag");
    document.querySelectorAll("script").forEach((script) => script.remove());
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    restoreGpc();
    clearCookies();
    localStorage.clear();
    document.documentElement.removeAttribute("data-consent-pending");
  });

  it.each(gpcMatrix)("applies the policy for $name with GPC $gpc", async (row) => {
    if (row.cookie) document.cookie = row.cookie;
    stubTimeZone(row.timeZone);
    stubGpc(row.gpc);
    const analytics = row.gpc ? "denied" : row.analytics;
    const ads = row.gpc ? "denied" : row.ads;
    const RegionProvider = await loadProvider();

    let policyId: string | undefined;
    let activeUI: string | undefined;
    const Probe = () => {
      const resolution = usePolicyResolution();
      policyId = resolution.status === "matched" ? resolution.policyId : undefined;
      activeUI = useActiveUI() ?? "none";
      return null;
    };

    render(
      <RegionProvider>
        <Probe />
      </RegionProvider>
    );

    await waitFor(() => {
      expect(policyId).toBeTruthy();
    });

    expect(policyId).toBe(row.policyId);
    expect(activeUI === "banner").toBe(row.banner);

    await waitFor(() => {
      expect(firstDefaultParams()?.analytics_storage).toBe(analytics);
    });
    expect(firstDefaultParams()?.ad_storage).toBe(ads);

    await waitFor(() => {
      expect(lastConsentParams()?.analytics_storage).toBe(analytics);
    });
    expect(lastConsentParams()?.ad_storage).toBe(ads);
  });

  it.each(rows)("settles the pending attribute for $name", async (row) => {
    if (row.cookie) document.cookie = row.cookie;
    stubTimeZone(row.timeZone);
    document.documentElement.setAttribute("data-consent-pending", "");
    const RegionProvider = await loadProvider();

    let policyId: string | undefined;
    const Probe = () => {
      const resolution = usePolicyResolution();
      policyId = resolution.status === "matched" ? resolution.policyId : undefined;
      return null;
    };

    render(
      <RegionProvider>
        <Probe />
      </RegionProvider>
    );

    await waitFor(() => {
      expect(policyId).toBeTruthy();
    });

    if (row.banner) {
      expect(document.documentElement.hasAttribute("data-consent-pending")).toBe(true);
    } else {
      await waitFor(() => {
        expect(document.documentElement.hasAttribute("data-consent-pending")).toBe(false);
      });
    }
  });

  it("drops the pending attribute once a choice is made", async () => {
    stubTimeZone("Europe/Berlin");
    document.documentElement.setAttribute("data-consent-pending", "");
    const RegionProvider = await loadProvider();

    let activeUI: string | undefined;
    let save: ReturnType<typeof useSaveConsents> | undefined;
    const Probe = () => {
      activeUI = useActiveUI() ?? "none";
      save = useSaveConsents();
      return null;
    };

    render(
      <RegionProvider>
        <Probe />
      </RegionProvider>
    );

    await waitFor(() => {
      expect(activeUI).toBe("banner");
    });
    expect(document.documentElement.hasAttribute("data-consent-pending")).toBe(true);

    await act(async () => {
      await save?.("none");
    });

    await waitFor(() => {
      expect(document.documentElement.hasAttribute("data-consent-pending")).toBe(false);
    });
    expect(lastConsentParams()?.analytics_storage).toBe("denied");
    expect(lastConsentParams()?.ad_storage).toBe("denied");
  });

  it("asks for a fresh choice when a v2 consent cookie predates the v3 policy", async () => {
    stubTimeZone("Europe/Berlin");
    document.cookie =
      `c15t=i.t:${Date.now()},i.sid:sub_1,i.mpf:55396b0aa8ede02d5623e8a7535c9e35f21fff8e913f79a5fd4c520ceb31cdf1,c.marketing:1,c.measurement:1`;
    const RegionProvider = await loadProvider();

    let activeUI: string | undefined;
    let marketing = true;
    let measurement = true;
    let save: ReturnType<typeof useSaveConsents> | undefined;
    const Probe = () => {
      activeUI = useActiveUI() ?? "none";
      marketing = useConsent("marketing");
      measurement = useConsent("measurement");
      save = useSaveConsents();
      return null;
    };

    render(
      <RegionProvider>
        <Probe />
      </RegionProvider>
    );

    await waitFor(() => {
      expect(activeUI).toBe("banner");
    });
    expect(firstDefaultParams()?.analytics_storage).toBe("denied");
    expect(firstDefaultParams()?.ad_storage).toBe("denied");
    expect(marketing).toBe(false);
    expect(measurement).toBe(false);
    expect(
      consentCommands().filter((entry) => entry[1] !== "default")
    ).toEqual([]);

    await act(async () => {
      await save?.("all");
    });

    await waitFor(() => {
      expect(lastConsentParams()?.analytics_storage).toBe("granted");
    });
    expect(lastConsentParams()?.ad_storage).toBe("granted");
    expect(activeUI).toBe("none");
  });
});

const APP_FONT_FAMILY =
  '"Manrope Variable", "Manrope", "Manrope Fallback", system-ui, -apple-system, "Segoe UI", sans-serif';

const mediaListeners: ((event: MediaQueryListEvent) => void)[] = [];

const isClassNameStyle = (value: unknown): value is ClassNameStyle =>
  typeof value === "object" && value !== null;

const slotStyle = (value: unknown): ClassNameStyle => {
  if (!isClassNameStyle(value)) throw new Error("Expected a slot style");
  return value;
};

const themeStyleElement = (): string =>
  document.getElementById("c15t-theme")?.innerHTML ?? "";

beforeEach(() => {
  window.localStorage.clear();
  mediaListeners.length = 0;
  document.documentElement.className = "";
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.dataset.appVisible = "true";
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => {
        mediaListeners.push(listener);
      },
      removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => {
        const index = mediaListeners.indexOf(listener);
        if (index >= 0) mediaListeners.splice(index, 1);
      },
    })),
  });
});

describe("consentTheme", () => {
  it("builds the palette and colour scheme from the selected theme", () => {
    const dark = consentTheme("dark");
    const light = consentTheme("light");

    expect(dark.colorScheme).toBe("dark");
    expect(light.colorScheme).toBe("light");

    expect(dark.theme?.colors?.surface).toBe(themeTokens.dark.bg);
    expect(light.theme?.colors?.surface).toBe(themeTokens.light.bg);
    expect(dark.theme?.colors?.text).toBe(themeTokens.dark.text);
    expect(light.theme?.colors?.text).toBe(themeTokens.light.text);
    expect(dark.theme?.colors?.overlay).toBe(themeTokens.dark.overlay);
    expect(light.theme?.colors?.overlay).toBe(themeTokens.light.overlay);

    // c15t resolves the active palette from `colors` plus `dark`; both keys
    // carry the same tokens so the banner matches whichever scheme is active.
    expect(dark.theme?.dark).toEqual(dark.theme?.colors);
    expect(light.theme?.dark).toEqual(light.theme?.colors);
  });

  it("keeps the dark output equivalent to the previous dark theme", () => {
    const { theme } = consentTheme("dark");

    expect(theme?.colors?.primary).toBe(themeTokens.dark.a);
    expect(theme?.colors?.primaryHover).toBe(themeTokens.dark.b);
    expect(theme?.colors?.surfaceHover).toBe(themeTokens.dark["consent-surface-hover"]);
    expect(theme?.colors?.border).toBe(themeTokens.dark["line-strong"]);
    expect(theme?.colors?.borderHover).toBe(themeTokens.dark["white-22"]);
    expect(theme?.colors?.textMuted).toBe(themeTokens.dark["white-66"]);
    expect(theme?.colors?.textOnPrimary).toBe(themeTokens.dark["on-accent"]);

    expect(theme?.typography?.fontFamily).toBe(APP_FONT_FAMILY);
    expect(theme?.typography?.fontSize).toEqual({
      sm: "1.4rem",
      base: "1.6rem",
      lg: "2.2rem",
    });
    expect(theme?.spacing).toEqual({
      xs: "0.6rem",
      sm: "1rem",
      md: "1.6rem",
      lg: "2.4rem",
      xl: "3.2rem",
    });
    expect(theme?.radius).toEqual({
      sm: "0.8rem",
      md: "1.2rem",
      lg: "1.6rem",
      full: "9999px",
    });
    expect(theme?.consentActions).toEqual({
      accept: { variant: "primary", mode: "filled" },
      reject: { variant: "neutral", mode: "ghost" },
      customize: { variant: "neutral", mode: "ghost" },
    });

    const card = slotStyle(theme?.slots?.consentBannerCard);
    expect(card.style?.background).toBe(themeTokens.dark["consent-card"]);
    expect(card.style?.border).toBe(
      `1px solid ${themeTokens.dark["consent-card-border"]}`
    );
    expect(card.style?.boxShadow).toBe(
      `0 0.8rem 4rem ${themeTokens.dark["consent-shadow"]}`
    );

    const footer = slotStyle(theme?.slots?.consentBannerFooter);
    expect(footer.style?.background).toBe("transparent");
    expect(footer.style?.gap).toBe("1rem");
  });
});

describe("ConsentProvider", () => {
  it("switches the c15t colour scheme and theme variables with the app theme", async () => {
    window.localStorage.setItem("theme", "dark");
    const themeButtonLabel = "Current theme";

    const Probe = () => {
      const { theme, toggle } = useTheme();
      return (
        <button type="button" aria-label={themeButtonLabel} onClick={toggle}>
          {theme}
        </button>
      );
    };

    render(
      <ThemeProvider>
        <ConsentProvider>
          <Probe />
        </ConsentProvider>
      </ThemeProvider>
    );

    expect(screen.getByRole("button", { name: themeButtonLabel })).toHaveTextContent("dark");
    await waitFor(() => expect(screen.getByTestId("consent-banner-card")).toBeInTheDocument());
    expect(screen.getByTestId("consent-banner-title")).toHaveTextContent("We value your privacy");
    expect(document.querySelector("#consent-dialog-root")).not.toBeInTheDocument();
    expect(document.documentElement.classList.contains("c15t-dark")).toBe(true);
    expect(themeStyleElement()).toContain(`--c15t-surface: ${themeTokens.dark.bg}`);

    await act(async () => {
      screen.getByRole("button", { name: themeButtonLabel }).click();
    });

    expect(screen.getByRole("button", { name: themeButtonLabel })).toHaveTextContent("light");
    await waitFor(() => expect(screen.getByTestId("consent-banner-card")).toBeInTheDocument());
    expect(screen.getByTestId("consent-banner-title")).toHaveTextContent("We value your privacy");
    expect(document.documentElement.classList.contains("c15t-dark")).toBe(false);
    expect(themeStyleElement()).toContain(`--c15t-surface: ${themeTokens.light.bg}`);
    expect(themeStyleElement()).not.toContain(`--c15t-surface: ${themeTokens.dark.bg}`);
  });
});
