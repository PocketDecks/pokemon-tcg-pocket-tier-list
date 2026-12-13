import { describe, expect, it } from "vitest";
import { ALL_EXPANSIONS } from "../constants";
import { routeHeadFor } from "../route-head";

const feedback = {
  title: "Send feedback",
  intro: "Found a bug, spotted odd data, or have an idea? Tell us.",
};

describe("routeHeadFor", () => {
  it("uses the latest covered expansion in the tier-list title", () => {
    const head = routeHeadFor("/tier-list/", "en", "Dual Fusion", ALL_EXPANSIONS, feedback);
    expect(head?.title).toBe("Pokemon TCG Pocket Tier List: Best Dual Fusion Decks | Top Pocket Decks");
    expect(head?.description).toContain("Dual Fusion");
  });

  it("keeps the Japanese tier-list title in Japanese", () => {
    const head = routeHeadFor("/tier-list", "ja", "Dual Fusion", ALL_EXPANSIONS, feedback);
    expect(head?.title).toContain("ポケポケ ティアリスト");
    expect(head?.description).toContain("Dual Fusion");
  });

  it("returns the static route title when the path changes", () => {
    expect(routeHeadFor("/statistics", "en", null, ALL_EXPANSIONS, feedback)?.title)
      .toBe("Pokemon TCG Pocket Meta Statistics & Trends | Top Pocket Decks");
    expect(routeHeadFor("/compare/", "en", null, ALL_EXPANSIONS, feedback)?.title)
      .toBe("Compare Pokemon TCG Pocket Decks Side by Side | Top Pocket Decks");
  });

  it("resolves expansion detail titles from the expansion list", () => {
    const head = routeHeadFor("/expansion-list/a1", "en", null, ALL_EXPANSIONS, feedback);
    expect(head?.title).toBe("Pokemon TCG Pocket Genetic Apex (A1): Cards & Decks | Top Pocket Decks");
    expect(head?.description).toContain("Genetic Apex");
  });

  it("gives feedback a page-specific title and description", () => {
    const head = routeHeadFor("/feedback/", "en", null, ALL_EXPANSIONS, feedback);
    expect(head).toEqual({
      title: "Send feedback | Top Pocket Decks",
      description: feedback.intro,
    });
  });

  it("uses the 404 title for an unknown route", () => {
    expect(routeHeadFor("/missing-page", "en", null, ALL_EXPANSIONS, feedback)?.title)
      .toBe("Page not found | Top Pocket Decks");
  });

  it("leaves the title untouched while latest expansion data is loading", () => {
    expect(routeHeadFor("/tier-list", "en", null, ALL_EXPANSIONS, feedback)).toBeNull();
  });
});
