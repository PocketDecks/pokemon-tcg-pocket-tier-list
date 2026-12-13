import { describe, expect, it } from "vitest";
import { buildDecks } from "../build-decks";
import { SortBy } from "../sort-by";
import bestDecks from "../../../public/data/best-decks.json";

const options = {
  missingCounts: {},
  includeEx: true,
  deckAmount: 100,
  sortBy: SortBy.POWER,
  latestExpansionId: null,
  latestExpansionCards: null,
  applyPairedTrim: false,
};

describe("published 20d decks under the attacking-energy filter", () => {
  it("keeps both Mega Altaria variants under Psychic", () => {
    const decks = buildDecks(bestDecks as never, { ...options, energy: "Psychic" });
    const names = decks.map((deck) => deck.name);
    expect(names).toContain("mega-altaria-ex-b1-102&espeon-b3a-020");
    expect(names).toContain("mega-altaria-ex-b1-102&greninja-a1-089");
  });

  it("keeps only Water attackers under Water", () => {
    const decks = buildDecks(bestDecks as never, { ...options, energy: "Water" });
    expect(decks.map((deck) => deck.name)).toContain("mega-greninja-ex-c1-042&greninja-a1-089");
    expect(decks.map((deck) => deck.name)).not.toContain("mega-altaria-ex-b1-102&espeon-b3a-020");
  });

  it("still filters out genuinely off-type attackers under Psychic", () => {
    const decks = buildDecks(bestDecks as never, { ...options, energy: "Psychic" });
    const names = decks.map((deck) => deck.name);
    expect(names).not.toContain("mega-greninja-ex-c1-042&greninja-a1-089");
    expect(names).not.toContain("umbreon-c1-084&greninja-a1-089");
  });
});
