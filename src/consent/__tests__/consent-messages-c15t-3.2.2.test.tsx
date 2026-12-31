import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { baseTranslations } from "@c15t/translations/all";
import { consentMessages } from "../consent-messages";

const BUNDLED_TRANSLATIONS_VERSION = "3.2.2";

const BRITISH_ENGLISH_OVERRIDES = {
  "common.customize": {
    american: "Customize",
    british: "Customise",
  },
  "cookieBanner.description": {
    american:
      "This site uses cookies to improve your browsing experience, analyze site traffic, and show personalized content.",
    british:
      "This site uses cookies to improve your browsing experience, analyse site traffic, and show personalised content.",
  },
  "consentManagerDialog.description": {
    american:
      "Customize your privacy settings here. You can choose which types of cookies and tracking technologies you allow.",
    british:
      "Customise your privacy settings here. You can choose which types of cookies and tracking technologies you allow.",
  },
  "consentTypes.functionality.description": {
    american: "These cookies enable enhanced functionality and personalization of the website.",
    british: "These cookies enable enhanced functionality and personalisation of the website.",
  },
};

const APP_LANGUAGES = ["de", "es", "fr", "it", "pt", "ro", "zh"] as const;

interface Leaves {
  [path: string]: string;
}

const flatten = (value: unknown, path = ""): Leaves => {
  if (value !== null && typeof value === "object") {
    return Object.entries(value).reduce<Leaves>(
      (leaves, [key, child]) => Object.assign(leaves, flatten(child, path ? `${path}.${key}` : key)),
      {}
    );
  }
  return { [path]: String(value) };
};

const usedSections = (translations: (typeof baseTranslations)["en"]) => ({
  common: translations.common,
  cookieBanner: translations.cookieBanner,
  consentManagerDialog: translations.consentManagerDialog,
  consentTypes: translations.consentTypes,
  legalLinks: { privacyPolicy: translations.legalLinks?.privacyPolicy },
});

describe("consent messages bundled from @c15t/translations 3.2.2", () => {
  it("is generated from the installed @c15t/translations version", () => {
    const packageJson: unknown = JSON.parse(
      readFileSync(resolve(process.cwd(), "node_modules/@c15t/translations/package.json"), "utf8")
    );
    if (typeof packageJson !== "object" || packageJson === null || !("version" in packageJson) || typeof packageJson.version !== "string") {
      throw new Error("@c15t/translations/package.json has no version");
    }

    expect(packageJson.version).toBe(BUNDLED_TRANSLATIONS_VERSION);
  });

  it("bundles exactly the languages the app maps to", () => {
    expect(Object.keys(consentMessages).sort()).toEqual([
      "de",
      "en",
      "es",
      "fr",
      "it",
      "pt",
      "ro",
      "zh",
    ]);
  });

  it("renders upstream Japanese copy without a local override", async () => {
    document.documentElement.dataset.appVisible = "true";
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    });
    const instance = createInstance();
    await instance.init({
      lng: "ja",
      fallbackLng: "en",
      resources: {},
      interpolation: { escapeValue: false },
    });
    const { default: ConsentProvider } = await import("../ConsentProvider");
    const { ThemeProvider } = await import("../../contexts/ThemeContext");
    const view = render(
      <I18nextProvider i18n={instance}>
        <ThemeProvider>
          <ConsentProvider>{null}</ConsentProvider>
        </ThemeProvider>
      </I18nextProvider>
    );

    try {
      expect(await screen.findByText(baseTranslations.ja.cookieBanner.title)).toBeInTheDocument();
    } finally {
      view.unmount();
      delete document.documentElement.dataset.appVisible;
    }
  });

  it("carries only the British English overrides for en", () => {
    const expected = Object.fromEntries(
      Object.entries(BRITISH_ENGLISH_OVERRIDES).map(([path, { british }]) => [path, british])
    );

    expect(flatten(consentMessages.en)).toEqual(expected);
  });

  it("keeps the c15t American strings that the British overrides replace", () => {
    const base = flatten(baseTranslations.en);

    for (const [path, { american }] of Object.entries(BRITISH_ENGLISH_OVERRIDES)) {
      expect(base[path]).toBe(american);
    }
  });

  it.each(APP_LANGUAGES)("matches c15t's %s copy for the sections the app uses", (language) => {
    const bundled = flatten(consentMessages[language]);
    const upstream = flatten(usedSections(baseTranslations[language]));

    expect(Object.keys(bundled).length).toBeGreaterThan(0);
    for (const [path, value] of Object.entries(bundled)) {
      expect(upstream[path]).toBe(value);
    }
  });
});
