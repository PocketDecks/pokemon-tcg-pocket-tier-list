import { describe, expect, it } from "vitest";
import type { CardType } from "../cards-api";
import { compareDeckCards, compareMatchupProfiles, headToHead, overallWinRate } from "../compare-decks";

const card = (id: string, name: string): CardType => ({
  id,
  name,
  rarity: "Common",
  pack: "A1",
  type: "Basic",
  supertype: "Pokemon",
  health: 60,
  stage: "Basic",
  image: `https://raw.githubusercontent.com/example/cards/${id}.webp`,
  ex: false,
  set: "A1",
  deckBuilderNr: 1,
});

const altaria = card("b1-184", "Altaria");
const espeon = card("b3a-020", "Espeon");
const potion = card("a1-219", "Potion");
const sabrina = card("a1-225", "Sabrina");

describe("compareDeckCards", () => {
  it("splits shared cards from the copies each deck runs alone", () => {
    const deckA = [altaria, altaria, espeon, potion];
    const deckB = [altaria, espeon, espeon, sabrina];

    const diff = compareDeckCards(deckA, deckB);

    expect(diff.shared.map((entry) => [entry.card.id, entry.countA, entry.countB])).toEqual([
      ["b1-184", 2, 1],
      ["b3a-020", 1, 2],
    ]);
    expect(diff.onlyA.map((entry) => [entry.card.id, entry.countA])).toEqual([["a1-219", 1]]);
    expect(diff.onlyB.map((entry) => [entry.card.id, entry.countB])).toEqual([["a1-225", 1]]);
  });

  it("keeps a card out of the shared list when only one deck runs it", () => {
    const diff = compareDeckCards([altaria], [espeon]);

    expect(diff.shared).toEqual([]);
    expect(diff.onlyA.map((entry) => entry.card.name)).toEqual(["Altaria"]);
    expect(diff.onlyB.map((entry) => entry.card.name)).toEqual(["Espeon"]);
  });

  it("orders every column by card name so the output is stable", () => {
    const diff = compareDeckCards(
      [sabrina, altaria, potion],
      [sabrina, espeon, potion]
    );

    expect(diff.shared.map((entry) => entry.card.name)).toEqual(["Potion", "Sabrina"]);
    expect(diff.onlyA.map((entry) => entry.card.name)).toEqual(["Altaria"]);
    expect(diff.onlyB.map((entry) => entry.card.name)).toEqual(["Espeon"]);
  });
});

describe("headToHead", () => {
  const matchups = {
    "altaria-espeon": [
      { name: "charizard", winRate: 0.6, totalGames: 40 },
      { name: "Total", winRate: 0.55, totalGames: 400 },
    ],
    charizard: [{ name: "altaria-espeon", winRate: 0.4, totalGames: 40 }],
    empty: [{ name: "altaria-espeon", winRate: 0, totalGames: 0 }],
  };

  it("reads the directed row keyed by the first deck", () => {
    expect(headToHead(matchups, "altaria-espeon", "charizard")).toEqual({
      winRate: 0.6,
      games: 40,
    });
    expect(headToHead(matchups, "charizard", "altaria-espeon")).toEqual({
      winRate: 0.4,
      games: 40,
    });
  });

  it("returns null when the row is missing or has no recorded games", () => {
    expect(headToHead(matchups, "altaria-espeon", "missing")).toBeNull();
    expect(headToHead(matchups, "empty", "altaria-espeon")).toBeNull();
    expect(headToHead(matchups, "missing", "charizard")).toBeNull();
    expect(headToHead(null, "altaria-espeon", "charizard")).toBeNull();
  });

  it("does not read an inherited prototype key as a matchup row", () => {
    expect(headToHead(matchups, "constructor", "charizard")).toBeNull();
  });
});

describe("compareMatchupProfiles", () => {
  const matchups = {
    altaria: [
      { name: "charizard", winRate: 0.7, totalGames: 60 },
      { name: "suicune", winRate: 0.4, totalGames: 10 },
      { name: "Total", winRate: 0.55, totalGames: 400 },
    ],
    charizard: [
      { name: "altaria", winRate: 0.3, totalGames: 60 },
      { name: "suicune", winRate: 0.55, totalGames: 30 },
      { name: "hoopa", winRate: 0.5, totalGames: 5 },
      { name: "Total", winRate: 0.5, totalGames: 300 },
    ],
  };
  const shares = {
    suicune: { share: 0.12 },
    hoopa: { share: 0.03 },
  };

  it("lists every opponent either deck faced with both rates and the opponent's share", () => {
    const rows = compareMatchupProfiles(matchups, "altaria", "charizard", shares);

    expect(rows.map((row) => row.opponent)).toEqual(["suicune", "hoopa"]);
    expect(rows[0]).toEqual({
      opponent: "suicune",
      a: { winRate: 0.4, games: 10 },
      b: { winRate: 0.55, games: 30 },
      share: 0.12,
    });
    expect(rows[1]).toEqual({
      opponent: "hoopa",
      a: null,
      b: { winRate: 0.5, games: 5 },
      share: 0.03,
    });
  });

  it("orders by meta share before sample size and leaves an unknown share null", () => {
    const rows = compareMatchupProfiles(
      {
        altaria: [
          { name: "heavy", winRate: 0.5, totalGames: 4 },
          { name: "light", winRate: 0.5, totalGames: 400 },
        ],
        charizard: [{ name: "heavy", winRate: 0.5, totalGames: 4 }],
      },
      "altaria",
      "charizard",
      { heavy: { share: 0.2 } }
    );

    expect(rows.map((row) => [row.opponent, row.share])).toEqual([
      ["heavy", 0.2],
      ["light", null],
    ]);
  });

  it("keeps a heavy opponent neither deck has played, with its samples left empty", () => {
    const rows = compareMatchupProfiles(
      {
        altaria: [{ name: "light", winRate: 0.5, totalGames: 400 }],
        charizard: [{ name: "light", winRate: 0.5, totalGames: 300 }],
      },
      "altaria",
      "charizard",
      { heavy: { share: 0.3 }, light: { share: 0.1 } },
      2
    );

    expect(rows.map((row) => [row.opponent, row.a?.games ?? null, row.b?.games ?? null, row.share])).toEqual([
      ["heavy", null, null, 0.3],
      ["light", 400, 300, 0.1],
    ]);
  });

  it("drops the Total row and both decks, respects the limit and handles missing data", () => {
    const rows = compareMatchupProfiles(matchups, "altaria", "charizard", shares);

    expect(rows).toHaveLength(2);
    expect(rows.some((row) => row.opponent === "Total")).toBe(false);
    expect(rows.some((row) => row.opponent === "altaria" || row.opponent === "charizard")).toBe(
      false
    );
    expect(compareMatchupProfiles(matchups, "altaria", "charizard", shares, 1)).toHaveLength(1);
    expect(compareMatchupProfiles(null, "altaria", "charizard", shares)).toEqual([]);
  });
});

describe("overallWinRate", () => {
  it("reads the Total row for the deck", () => {
    const matchups = {
      "altaria-espeon": [{ name: "Total", winRate: 0.55, totalGames: 400 }],
    };

    expect(overallWinRate(matchups, "altaria-espeon")).toEqual({ winRate: 0.55, games: 400 });
    expect(overallWinRate(matchups, "charizard")).toBeNull();
  });
});
