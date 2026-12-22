import { describe, expect, it } from "vitest";
import en from "../en_translation.json";
import jaSeo from "../ja_seo.json";

const locales = import.meta.glob<{ a11y: Record<string, string>; filter: Record<string, string> }>(
  "../*_translation.json",
  { eager: true, import: "default" }
);

describe("window ladder copy", () => {
  it("describes sign-in and Supporter rungs in English", () => {
    expect(en.a11y.lockedOptionFree).toMatch(/20d/);
    expect(en.a11y.lockedOptionFree).toMatch(/Supporter/);
    expect(en.a11y.lockedOptionFree).not.toMatch(/more filters/);
    expect(en.filter.supporterExplanation).toContain("Sign in for the 20d window");
    expect(en.filter.supporterExplanation).toContain("become a Supporter for more filters");
    expect(en.filter.supporterExplanation).toContain("10d");
    expect(en.filter.supporterExplanation).toContain("since-expansion");
    expect(en.filter.freeAccountExplanation).not.toMatch(/Sign in/);
    expect(en.filter.freeAccountExplanation).toContain("Become a Supporter for more filters");
    expect(en.filter.freeAccountExplanation).toContain("10d");
    expect(en.filter.freeAccountExplanation).toContain("since-expansion");
  });

  it("carries the free-account explanation in every locale", () => {
    expect(Object.keys(locales)).toHaveLength(11);
    for (const [path, locale] of Object.entries(locales)) {
      expect(locale.filter.freeAccountExplanation?.trim(), path).toBeTruthy();
      expect(locale.filter.supporterExplanation?.trim(), path).toBeTruthy();
      expect(locale.a11y.lockedOptionFree?.trim(), path).toBeTruthy();
      expect(locale.filter.freeAccountExplanation, path).toContain("10d");
      expect(locale.filter.supporterExplanation, path).toContain("10d");
      if (!path.endsWith("/en_translation.json")) {
        expect(locale.filter.freeAccountExplanation, path).not.toBe(en.filter.freeAccountExplanation);
      }
    }
  });

  it("does not claim both Supporter windows include more tournaments in Japanese SEO copy", () => {
    expect(jaSeo.supporter.perksBody).not.toContain("どちらもより多くの大会");
    expect(jaSeo.supporter.perksBody).toContain("最も短く");
  });
});
