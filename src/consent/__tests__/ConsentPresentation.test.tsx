import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { clearConsentRuntimeCache } from "c15t";
import { baseTranslations } from "@c15t/translations/all";
import { createInstance } from 'i18next';
import type { i18n as I18nInstance } from 'i18next';
import { I18nextProvider } from "react-i18next";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import { consentTheme } from "../consent-theme";
import { consentMessages } from "../consent-messages";

vi.mock("@c15t/scripts/google-tag", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@c15t/scripts/google-tag")>();
  return {
    ...actual,
    gtag: (options: Parameters<typeof actual.gtag>[0]) => ({
      ...actual.gtag(options),
      id: `gtag-${crypto.randomUUID()}`,
    }),
  };
});

const clearCookies = () => {
  for (const entry of document.cookie.split(";")) {
    const name = entry.split("=")[0]?.trim();
    if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  }
};

const createLanguageInstance = async (language: string): Promise<I18nInstance> => {
  const instance = createInstance();
  await instance.init({
    lng: language,
    fallbackLng: "en",
    resources: {},
    interpolation: { escapeValue: false },
  });
  return instance;
};

const renderWithLanguage = async (language: string, children: ReactNode) => {
  const instance = await createLanguageInstance(language);
  const ConsentProvider = (await import("../ConsentProvider")).default;
  const { ThemeProvider } = await import("../../contexts/ThemeContext");
  render(
    <I18nextProvider i18n={instance}>
      <ThemeProvider>
        <ConsentProvider>{children}</ConsentProvider>
      </ThemeProvider>
    </I18nextProvider>
  );
  return instance;
};

const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByTestId("consent-banner-customize-button"));
  return screen.findByTestId("consent-dialog-card");
};

describe("ConsentProvider presentation", () => {
  beforeEach(() => {
    clearConsentRuntimeCache();
    document.documentElement.dataset.appVisible = "true";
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
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.resetModules();
    delete document.documentElement.dataset.appVisible;
    clearCookies();
    localStorage.clear();
  });

  it("links the privacy policy from the banner and the dialog", async () => {
    const user = userEvent.setup();
    await renderWithLanguage("en", null);

    const banner = await screen.findByTestId("consent-banner-root");
    const bannerLink = banner.querySelector(`a[href="/privacy/"]`);
    expect(bannerLink).not.toBeNull();
    expect(bannerLink).toHaveTextContent(baseTranslations.en.legalLinks.privacyPolicy);

    const dialog = await openDialog(user);
    const dialogLink = dialog.querySelector(`a[href="/privacy/"]`);
    expect(dialogLink).not.toBeNull();
    expect(dialogLink).toHaveTextContent(baseTranslations.en.legalLinks.privacyPolicy);
  });

  it("offers marketing in the dialog for visitors in Europe", async () => {
    document.cookie = "pd_geo=DE-";
    const user = userEvent.setup();
    await renderWithLanguage("en", null);

    const dialog = await openDialog(user);
    expect(dialog).toHaveTextContent(baseTranslations.en.consentTypes.marketing.title);
  });

  it("shows no c15t branding in the dialog or the banner", async () => {
    vi.stubEnv("DEV", false);
    const user = userEvent.setup();
    await renderWithLanguage("en", null);

    await screen.findByTestId("consent-banner-root");
    expect(screen.queryByTestId("consent-banner-branding")).toBeNull();
    expect(screen.queryByTestId("consent-widget-branding")).toBeNull();
    expect(screen.queryByTestId("consent-dialog-branding")).toBeNull();

    await openDialog(user);
    expect(screen.queryByTestId("consent-dialog-branding")).toBeNull();
    expect(screen.queryByTestId("consent-widget-branding")).toBeNull();
  });

  it("uses British English in the English banner", async () => {
    await renderWithLanguage("en", null);

    const banner = await screen.findByTestId("consent-banner-root");
    expect(banner.querySelector('[data-testid="consent-banner-customize-button"]')).toHaveTextContent(
      "Customise"
    );
    expect(banner).toHaveTextContent("analyse site traffic");
    expect(banner).toHaveTextContent("personalised content");
  });

  it("portals the fixed banner outside the app content", async () => {
    await renderWithLanguage("en", null);

    const banner = await screen.findByTestId("consent-banner-root");
    expect(banner.parentElement).toBe(document.body);
    expect(document.querySelector('[data-testid="consent-banner-root"]')).not.toBeNull();
  });

  it.each(["dark", "light"] as const)("uses a filled accept action in the %s theme", (theme) => {
    expect(consentTheme(theme).theme?.consentActions?.accept).toEqual({
      variant: "primary",
      mode: "filled",
    });
  });

  it.each(["dark", "light"] as const)("resolves the accept action to the solid F green token in the %s theme", async (theme) => {
    localStorage.setItem("theme", theme);
    const overrides = readFileSync(resolve(process.cwd(), "src/consent/consent-overrides.css"), "utf8");
    const style = document.createElement("style");
    style.textContent = overrides;
    document.head.append(style);

    try {
      await renderWithLanguage("en", null);
      const button = await screen.findByTestId("consent-banner-accept-button");

      if (theme === "dark") {
        expect(document.documentElement).toHaveClass("c15t-dark");
      } else {
        expect(document.documentElement).not.toHaveClass("c15t-dark");
      }

      const computed = getComputedStyle(button);
      expect(computed.getPropertyValue("--button-primary")).toBe("var(--f)");
      expect(computed.getPropertyValue("--button-primary-dark")).toBe("var(--f)");
      expect(computed.getPropertyValue("--button-primary-hover-dark")).toBe("var(--f)");
      expect(computed.getPropertyValue("--button-background-color")).toBe("var(--on-accent)");
      expect(computed.getPropertyValue("--button-background-color-dark")).toBe("var(--on-accent)");
    } finally {
      style.remove();
    }
  });

  it.each([
    ["de", "de"],
    ["fr", "fr"],
    ["zh-CN", "zh"],
    ["zh-TW", "en"],
  ])("shows c15t copy for app language %s as %s", async (appLanguage, consentLanguage) => {
    await renderWithLanguage(appLanguage, null);

    await waitFor(() => {
      expect(screen.getByText(baseTranslations[consentLanguage as "en"].cookieBanner.title)).toBeInTheDocument();
    });
  });

  it("shows the bundled Japanese copy for app language ja", async () => {
    await renderWithLanguage("ja", null);

    await waitFor(() => {
      expect(screen.getByText(consentMessages.ja.cookieBanner.title)).toBeInTheDocument();
    });
  });

  it("follows the app language when it changes", async () => {
    const instance = await renderWithLanguage("de", null);

    await screen.findByText(baseTranslations.de.cookieBanner.title);

    await act(async () => {
      await instance.changeLanguage("fr");
    });

    await screen.findByText(baseTranslations.fr.cookieBanner.title);
  });

  it("opens the dialog from a footer link in a region with no banner", async () => {
    document.cookie = "pd_geo=JP-13";
    const user = userEvent.setup();
    const ConsentProvider = (await import("../ConsentProvider")).default;
    const { ConsentDialogLink } = await import("@c15t/react");
    const { ThemeProvider } = await import("../../contexts/ThemeContext");
    render(
      <ThemeProvider>
        <ConsentProvider>
          <ConsentDialogLink>Privacy settings</ConsentDialogLink>
        </ConsentProvider>
      </ThemeProvider>
    );

    await user.click(await screen.findByRole("button", { name: "Privacy settings" }));

    expect(await screen.findByTestId("consent-dialog-card", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByTestId("consent-banner-root")).toBeNull();
  });
});
