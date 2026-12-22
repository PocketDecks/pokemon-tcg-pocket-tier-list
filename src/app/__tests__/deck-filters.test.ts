import { describe, expect, it } from "vitest";
import {
  attackingEnergiesForLists,
  builtOnEnergiesForLists,
  cardToCount,
  cardToId,
  deckNameToIconIds,
  findUnresolvedCardIds,
  hasEnoughLatestExpansionCards,
  isAffordable,
  matchesBuiltOnEnergy,
  matchesEnergy,
  matchesExFilter,
  matchesTypeFilter,
  pokemonTypesForLists,
} from "../deck-filters";

// a1-001 Bulbasaur (Grass, not ex), a1-219 Erika (Trainer),
// a1-004 Venusaur ex (Grass, ex).
describe("card string parsing", () => {
  it("splits count from id", () => {
    expect(cardToId("2:a1-001")).toBe("a1-001");
    expect(cardToCount("2:a1-001")).toBe(2);
  });
});

describe("deckNameToIconIds", () => {
  it("takes the trailing id of a single-Pokémon deck name", () => {
    expect(deckNameToIconIds("bulbasaur-a1-001")).toEqual(["a1-001"]);
  });

  it("takes one id per side of a double deck name", () => {
    expect(deckNameToIconIds("venusaur-a1-004&bulbasaur-a1-001")).toEqual([
      "a1-004",
      "a1-001",
    ]);
  });

  it("takes the trailing ids of real mega-lucario deck names", () => {
    expect(deckNameToIconIds("mega-lucario-ex-b3-081&lucario-a2-092")).toEqual([
      "b3-081",
      "a2-092",
    ]);
  });

  it("takes the trailing id of a real mega-venusaur deck name", () => {
    expect(deckNameToIconIds("mega-venusaur-ex-b1a-004")).toEqual(["b1a-004"]);
  });
});

describe("findUnresolvedCardIds", () => {
  it("returns nothing when every card is in the mapping", () => {
    expect(
      findUnresolvedCardIds(["2:a1-001", "1:a1-219"])
    ).toEqual([]);
  });

  it("returns the ids missing from the card data", () => {
    expect(
      findUnresolvedCardIds(["2:a1-999", "1:a1-219"])
    ).toEqual(["a1-999"]);
  });
});

describe("isAffordable", () => {
  it("allows a list when the user is missing nothing", () => {
    expect(isAffordable(["2:a1-001"], {})).toBe(true);
  });

  it("rejects two copies when one is missing, but allows one", () => {
    expect(isAffordable(["2:a1-001"], { "a1-001": 1 })).toBe(false);
    expect(isAffordable(["1:a1-001"], { "a1-001": 1 })).toBe(true);
  });

  it("rejects a list when both copies are missing", () => {
    expect(isAffordable(["1:a1-001"], { "a1-001": 2 })).toBe(false);
  });
});

describe("matchesEnergy", () => {
  it("passes everything through when no energy is selected", () => {
    expect(matchesEnergy(["2:a1-004"], null)).toBe(true);
  });

  it("matches a list of the selected energy", () => {
    expect(matchesEnergy(["2:a1-001"], "Grass")).toBe(true);
  });

  it("rejects a list of another energy", () => {
    expect(matchesEnergy(["2:a1-001"], "Fire")).toBe(false);
  });

  it("lets Trainers through any energy filter", () => {
    expect(matchesEnergy(["1:a1-219"], "Fire")).toBe(true);
    expect(
      matchesEnergy(["2:a1-001", "1:a1-219"], "Grass")
    ).toBe(true);
  });

  it("lets colourless-only basics on an evolution line through", () => {
    expect(matchesEnergy(["2:b1-196", "1:b1-102"], "Psychic")).toBe(true);
    expect(matchesEnergy(["2:b1-184", "2:b3a-020"], "Psychic")).toBe(true);
  });

  it("passes the published Mega Altaria lists under Psychic", () => {
    expect(
      matchesEnergy(
        ["2:b1-196", "1:b1-102", "2:b1-184", "2:b3a-020", "2:b2b-040", "1:a4a-059", "2:pa-007", "2:b1-225"],
        "Psychic"
      )
    ).toBe(true);
    expect(
      matchesEnergy(
        ["2:b1-196", "1:b1-102", "2:a1-087", "2:a1-089", "2:b1-109", "2:pa-007"],
        "Psychic"
      )
    ).toBe(true);
  });

  it("still rejects a genuinely off-type attacker", () => {
    expect(matchesEnergy(["1:c1-042"], "Psychic")).toBe(false);
    expect(matchesEnergy(["2:a1-001", "1:c1-042"], "Grass")).toBe(false);
    expect(matchesEnergy(["1:b1-071"], "Psychic")).toBe(false);
  });

  it("exempts the tested tech printings by id", () => {
    expect(matchesEnergy(["1:a1-089"], "Psychic")).toBe(true);
    expect(matchesEnergy(["1:a3-066"], "Psychic")).toBe(true);
    expect(matchesEnergy(["1:b1-177"], "Psychic")).toBe(true);
    expect(matchesEnergy(["1:b3b-048"], "Fire")).toBe(true);
  });

  it("does not exempt ex attackers", () => {
    expect(matchesEnergy(["1:b1-073"], "Psychic")).toBe(false);
    expect(matchesEnergy(["1:c1-042"], "Psychic")).toBe(false);
  });

  it("requires dual-type attackers to pay in the selected energy", () => {
    expect(matchesEnergy(["1:c1-042"], "Water")).toBe(true);
    expect(matchesEnergy(["1:c1-042"], "Darkness")).toBe(false);
    expect(matchesEnergy(["1:c1-056"], "Psychic")).toBe(true);
    expect(matchesEnergy(["1:c1-056"], "Fighting")).toBe(false);
  });
});

describe("matchesTypeFilter", () => {
  it("passes everything through when no type is selected", () => {
    expect(matchesTypeFilter(["2:a1-001"], null, "include")).toBe(true);
    expect(matchesTypeFilter(["2:a1-001"], null, "exclude")).toBe(true);
  });

  it("includes when at least one listed Pokémon has the printed type", () => {
    expect(matchesTypeFilter(["2:a1-001", "1:a1-219"], "Grass", "include")).toBe(true);
    expect(matchesTypeFilter(["2:a1-001"], "Fire", "include")).toBe(false);
  });

  it("excludes when no listed Pokémon has the printed type", () => {
    expect(matchesTypeFilter(["2:a1-001"], "Fire", "exclude")).toBe(true);
    expect(matchesTypeFilter(["2:a1-001"], "Grass", "exclude")).toBe(false);
  });

  it("preserves dual-type handling on either subtype", () => {
    expect(matchesTypeFilter(["1:c1-042"], "Water", "include")).toBe(true);
    expect(matchesTypeFilter(["1:c1-042"], "Darkness", "include")).toBe(true);
    expect(matchesTypeFilter(["1:c1-056"], "Fighting", "include")).toBe(true);
  });

  it("lets trainer-only lists through in exclude mode and rejects them in include mode", () => {
    expect(matchesTypeFilter(["1:a1-219"], "Grass", "exclude")).toBe(true);
    expect(matchesTypeFilter(["1:a1-219"], "Grass", "include")).toBe(false);
  });
});

describe("matchesBuiltOnEnergy", () => {
  it("passes everything through when no energy is selected", () => {
    expect(matchesBuiltOnEnergy(["2:a1-001"], null)).toBe(true);
  });

  it("requires every Pokémon to carry the selected printed type and pay in it", () => {
    expect(matchesBuiltOnEnergy(["2:a1-001", "1:a1-219"], "Grass")).toBe(true);
    expect(matchesBuiltOnEnergy(["2:a1-001"], "Fire")).toBe(false);
    expect(matchesBuiltOnEnergy(["1:c1-042"], "Darkness")).toBe(false);
    expect(matchesBuiltOnEnergy(["1:c1-042"], "Water")).toBe(true);
    expect(matchesBuiltOnEnergy(["1:c1-042"], "Psychic")).toBe(false);
  });

  it("is stricter than the attacking-cost filter on colourless lines", () => {
    expect(matchesEnergy(["2:b1-196", "1:b1-102"], "Psychic")).toBe(true);
    expect(matchesBuiltOnEnergy(["2:b1-196", "1:b1-102"], "Psychic")).toBe(false);
  });

  it("admits exempt tech printings only when their attacks pay in the energy", () => {
    expect(matchesBuiltOnEnergy(["1:a1-089", "1:b1-102"], "Psychic")).toBe(false);
    expect(matchesBuiltOnEnergy(["1:a1-089"], "Water")).toBe(true);
    expect(matchesBuiltOnEnergy(["1:b3b-048"], "Fire")).toBe(true);
    expect(matchesBuiltOnEnergy(["1:b1-177"], "Psychic")).toBe(false);
  });
});

describe("matchesExFilter", () => {
  it("passes everything through when ex cards are included", () => {
    expect(matchesExFilter(["2:a1-004"], true)).toBe(true);
  });

  it("rejects a list containing an ex card when they are excluded", () => {
    expect(matchesExFilter(["2:a1-004"], false)).toBe(false);
  });

  it("keeps a list of non-ex Pokémon and Trainers", () => {
    expect(
      matchesExFilter(["2:a1-001", "1:a1-219"], false)
    ).toBe(true);
  });
});

describe("choice lists over unresolved card ids", () => {
  it("derives every dropdown option from resolvable lists only", () => {
    const valid = [["2:a1-001", "1:a1-219"]];
    const withUnresolved = [...valid, ["2:c99-001"]];

    expect(attackingEnergiesForLists(withUnresolved)).toEqual(
      attackingEnergiesForLists(valid)
    );
    expect(builtOnEnergiesForLists(withUnresolved)).toEqual(
      builtOnEnergiesForLists(valid)
    );
    expect(pokemonTypesForLists(withUnresolved)).toEqual(
      pokemonTypesForLists(valid)
    );
  });
});

describe("hasEnoughLatestExpansionCards", () => {
  const cards = ["2:a1-001", "1:a1-219"];

  it("passes when no minimum is set", () => {
    expect(hasEnoughLatestExpansionCards(cards, "a1", null)).toBe(
      true
    );
  });

  it("passes when the latest expansion is unknown", () => {
    expect(hasEnoughLatestExpansionCards(cards, null, 3)).toBe(
      true
    );
  });

  it("counts copies, not distinct cards", () => {
    expect(hasEnoughLatestExpansionCards(cards, "a1", 3)).toBe(
      true
    );
    expect(hasEnoughLatestExpansionCards(cards, "a1", 4)).toBe(
      false
    );
  });

  it("counts nothing from a different expansion", () => {
    expect(hasEnoughLatestExpansionCards(cards, "b4", 1)).toBe(
      false
    );
  });
});
