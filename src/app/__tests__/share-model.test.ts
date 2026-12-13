import { describe, expect, it } from "vitest";
import { buildShareModel } from "../share-model";
import type { ResolvedDeck } from "../deck-resolution";
import type { MatchupType } from "../deck-types";
import type { CardType } from "../cards-api";

const card = (id: string): CardType => ({
  id,
  name: id,
  rarity: "Diamond",
  pack: "Genetic Apex",
  type: "Basic",
  supertype: "Pokemon",
  health: 70,
  stage: "Basic",
  image: `https://cdn/cards/${id}.webp`,
  ex: false,
  set: "A1",
  deckBuilderNr: 1,
});

const deck: ResolvedDeck = {
  id: "self-a1-001",
  name: "self-a1-001",
  lists: [
    {
      cards: [card("a1-001"), card("a1-001")],
      score: 1,
      strength: 1,
      energyIds: [],
      deckCode: null,
    },
  ],
  bestList: {
    cards: [card("a1-001"), card("a1-001")],
    score: 1,
    strength: 1,
    energyIds: [],
    deckCode: null,
  },
  score: 1,
  strength: 1,
  expectedWinRate: 0.5,
  fieldCoverage: 1,
  powerScore: 10,
  freqScore: 1,
  metaScore: null,
  iconPrimary: card("a1-001"),
  iconSecondary: null,
};

const matchup = (name: string, winRate: number, totalGames = 100): MatchupType => ({ name, winRate, totalGames });

const build = (matchups: MatchupType[]) =>
  buildShareModel({
    t: (key: string) => (key === "window.20d" ? "20 Days" : key),
    language: "en",
    window: "20d",
    deck,
    deckName: "Self",
    tierLabel: "S",
    tierColour: "#FF7F7F",
    winRate: 0.5,
    metaShare: 0.1,
    games: 100,
    matchups,
    matchupsError: null,
  });

describe("buildShareModel", () => {
  it("orders strong opponents by win rate with a name tiebreak and caps at ten", () => {
    const many = Array.from({ length: 12 }, (_, index) =>
      matchup(`opp${String(index).padStart(2, "0")}-b1-0${String(index).padStart(2, "0")}`, 0.61 + index * 0.01)
    );
    const model = build([...many].reverse());

    expect(model.strong).toHaveLength(10);
    expect(model.strong[0]?.winRate).toBeGreaterThan(model.strong[9]?.winRate ?? 0);
    expect(model.strong.map((row) => row.winRate)).toEqual(
      model.strong.map((row) => row.winRate).sort((a, b) => b - a)
    );
    expect(model.strong.map((row) => row.name)).toEqual([
      "Opp11",
      "Opp10",
      "Opp09",
      "Opp08",
      "Opp07",
      "Opp06",
      "Opp05",
      "Opp04",
      "Opp03",
      "Opp02",
    ]);
  });

  it("breaks win-rate ties by opponent name so both pages agree", () => {
    const model = build([matchup("zeta-b1-003", 0.7), matchup("alpha-b1-001", 0.7), matchup("mid-b1-002", 0.7)]);

    expect(model.strong.map((row) => row.name)).toEqual(["Alpha", "Mid", "Zeta"]);
  });

  it("applies the strict thresholds and the sample floor", () => {
    const model = build([
      matchup("strong-b1-061", 0.61),
      matchup("edge-b1-060", 0.6),
      matchup("weak-b1-039", 0.39),
      matchup("wat-b1-040", 0.4),
      matchup("tiny-b1-020", 0.9, 20),
      matchup("Total", 0.9),
    ]);

    expect(model.strong.map((row) => row.name)).toEqual(["Strong"]);
    expect(model.weak.map((row) => row.name)).toEqual(["Weak"]);
  });

  it("drops the win rate when matchup data failed", () => {
    const failed = buildShareModel({
      t: (key: string) => key,
      language: "en",
      window: "20d",
      deck,
      deckName: "Self",
      tierLabel: null,
      tierColour: null,
      winRate: 0.5,
      metaShare: null,
      games: null,
      matchups: [],
      matchupsError: new Error("down"),
    });

    expect(failed.winRate).toBeNull();
  });
});
