import { describe, expect, it } from "vitest";
import { getSortValue } from "../sorting-helper";
import { SortBy } from "../../components/FilterContext";
import { FullDeckType } from "../../contexts/DecksContext";

const buildDeck = (overrides: Partial<FullDeckType>): FullDeckType => ({
  id: "deck",
  name: "deck",
  lists: [],
  bestList: { cards: [], score: 0, strength: 0, energyIds: [], deckCode: null },
  score: 1,
  popularity: 2,
  strength: 3,
  percentOfGames: 4,
  expectedWinRate: 0,
  fieldCoverage: 0,
  powerScore: null,
  freqScore: 0,
  metaScore: null,
  iconPrimary: {
    id: "card",
    name: "card",
    rarity: "Common",
    pack: "Pack",
    type: "Basic",
    supertype: "Pokemon",
    health: 100,
    stage: "Basic",
    image: "/card.png",
    ex: false,
    set: "A1",
    deckBuilderNr: 1,
  },
  iconSecondary: null,
  ...overrides,
});

describe("getSortValue", () => {
  it("reads the matching field for each sort option", () => {
    const deck = buildDeck({});

    expect(getSortValue(deck, SortBy.SCORE)).toBe(1);
    expect(getSortValue(deck, SortBy.POPULARITY)).toBe(2);
    expect(getSortValue(deck, SortBy.STRENGTH)).toBe(3);
  });

  it("returns 0 for an unrecognised sort option", () => {
    expect(getSortValue(buildDeck({}), "nonsense" as SortBy)).toBe(0);
  });
});

describe("getSortValue for the power metrics", () => {
  const deck = buildDeck({
    powerScore: 72.5,
    metaScore: 61.25,
    freqScore: 50,
  });

  it("sorts on power score", () => {
    expect(getSortValue(deck, SortBy.POWER)).toBe(72.5);
  });

  it("sorts on meta score", () => {
    expect(getSortValue(deck, SortBy.META)).toBe(61.25);
  });

  it("sinks unranked decks to the bottom rather than treating null as zero-ish", () => {
    const unranked = buildDeck({
      powerScore: null,
      metaScore: null,
      freqScore: 90,
    });
    expect(getSortValue(unranked, SortBy.POWER)).toBe(-1);
    expect(getSortValue(unranked, SortBy.META)).toBe(-1);
  });
});
