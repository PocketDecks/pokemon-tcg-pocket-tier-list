import { describe, expect, it } from "vitest";
import {
  aggregateCards,
  archiveErasForRecord,
  archetypeTotals,
  visibleArchiveRecords,
  cardGroupOf,
  coreCardsOf,
  hubPeak,
  isFoldedCard,
  mostIncluded,
  newestFirst,
  parseCardEntry,
  pickMatchups,
  sharedCoreCards,
  similarDecks,
} from "../hub-content";
import type { FullDeckType } from "../../../app/deck-types";
import type { HubVariantRecord } from "../../../app/use-hub-file";
import umbreonHub from "../../../../public/data/hubs/umbreon.json";

const resolve = (id: string) =>
    ({
      "a": { supertype: "Pokémon", subtype: "Grass" },
      "b": { supertype: "Trainer", subtype: "Supporter" },
      "c": { supertype: "Trainer", subtype: "Item" },
      "d": { supertype: "Trainer", subtype: "Tool" },
      "e": { supertype: "Trainer", subtype: "Stadium" },
    })[id];
const record = (overrides: Partial<HubVariantRecord> & { variant: string }): HubVariantRecord => ({
  name: overrides.variant,
  firstSeen: "2025-10-01",
  lastSeen: "2026-01-01",
  peakShare: null,
  peakDate: null,
  cards: [],
  ...overrides,
});

const deck = (name: string, cardIds: string[]): FullDeckType => ({
  id: name,
  name,
  lists: [],
  bestList: {
    cards: cardIds.map((id) => ({
      id,
      name: id,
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
    })),
    score: 0,
    strength: 0,
    energyIds: [],
    deckCode: null,
  },
  score: 0,
  strength: 0,
  expectedWinRate: 0,
  fieldCoverage: 0,
  powerScore: null,
  freqScore: 0,
  metaScore: null,
  popularity: 0,
  percentOfGames: 0,
  iconPrimary: {
    id: name,
    name,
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
});

describe("parseCardEntry", () => {
  it("splits a count and card id", () => {
    expect(parseCardEntry("2:b2b-007")).toEqual({ count: 2, id: "b2b-007" });
  });

  it("rejects an entry without a count", () => {
    expect(parseCardEntry("b2b-007")).toBeNull();
  });

  it("rejects a zero count so a malformed artefact entry never reads as a copy row", () => {
    expect(parseCardEntry("0:a1-001")).toBeNull();
    expect(parseCardEntry("2:A1-001")).toBeNull();
  });
});

describe("coreCardsOf", () => {
  it("keeps only the entries it can parse", () => {
    expect(coreCardsOf(["2:a1-004", "not a card", "1:b1-073"])).toEqual([
      { count: 2, id: "a1-004" },
      { count: 1, id: "b1-073" },
    ]);
  });
});

describe("sharedCoreCards", () => {
  it("keeps only cards present in every list, at the common copy count", () => {
    expect(
      sharedCoreCards([
        ["2:a", "1:b", "2:c"],
        ["1:a", "2:b", "2:c"],
        ["2:a", "1:b"],
      ])
    ).toEqual([
      { count: 1, id: "a" },
      { count: 1, id: "b" },
    ]);
  });

  it("is independent of list order", () => {
    const lists = [
      ["2:x", "1:y"],
      ["1:x", "2:y"],
    ];
    expect(sharedCoreCards(lists)).toEqual(sharedCoreCards([...lists].reverse()));
  });

  it("drops a card absent from one variant even when it is heavy elsewhere", () => {
    expect(
      sharedCoreCards([
        ["4:shared", "2:only-first"],
        ["4:shared"],
      ])
    ).toEqual([{ count: 4, id: "shared" }]);
  });

  it("returns the single list unchanged in membership", () => {
    expect(sharedCoreCards([["2:a", "1:b"]])).toEqual([
      { count: 2, id: "a" },
      { count: 1, id: "b" },
    ]);
  });

  it("returns empty when no card is common to all lists", () => {
    expect(sharedCoreCards([["1:a"], ["1:b"]])).toEqual([]);
    expect(sharedCoreCards([])).toEqual([]);
    expect(sharedCoreCards([[]])).toEqual([]);
  });

  it("matches the Hydreigon archetype intersection on the published hub data", () => {
    const hydreigon = [
      ["2:b1-155", "2:b1-157", "1:b1-151", "1:b3-115", "2:pa-007", "2:b1-225", "1:a1-225", "1:a2-150", "2:b2-145", "2:pa-005", "2:a3-144", "2:b4-148"],
      ["2:b1-155", "2:b1-157", "2:b4-100", "1:b4a-063", "2:pa-007", "1:a2-150", "1:b1-225", "2:a3-144", "2:pa-005", "1:b2-145", "2:b4-148", "1:a2-148", "1:b2b-069"],
      ["2:b1-155", "2:b1-157", "2:b1-109", "1:b1-151", "1:b1-121", "2:b1-225", "2:pa-007", "1:a2-150", "1:a2-155", "2:a3-144", "2:pa-005", "2:a2-148"],
      ["2:b1-155", "2:b1-157", "2:b1a-065", "1:b1-121", "1:b1-151", "2:pa-007", "2:b1-225", "1:a1-223", "1:a2-150", "2:pa-005", "2:a3-144", "2:a2-148"],
      ["2:b1-155", "1:b1-156", "2:b1-157", "1:a1-087", "1:a1-089", "1:b3b-041", "2:pa-007", "2:b1-225", "1:a2-150", "1:b3a-071", "2:a3-144", "2:pa-005", "2:b4-148"],
      ["2:b1-155", "2:b1-157", "1:b1-151", "1:b3-115", "2:b1-225", "2:c1-127", "1:a2-150", "2:pa-005", "2:a3-144", "1:b3-147", "2:b4-148", "2:b2b-069"],
      ["2:b1-155", "2:b1-157", "1:b3b-041", "1:b3-115", "2:c1-127", "2:b1-225", "1:a1-225", "2:a3-144", "2:pa-005", "1:b2-145", "2:b4-148", "2:b2b-069"],
      ["2:b1-155", "2:b1-157", "1:b1-151", "1:a3a-042", "2:pa-007", "1:a2b-070", "1:a1-225", "1:b1-225", "1:a2-150", "2:pa-005", "2:a3-144", "1:a3a-064", "1:b2-145", "2:a3-146"],
    ];
    const shared = sharedCoreCards(hydreigon);
    expect(shared.map((card) => card.id).sort()).toEqual(
      ["a3-144", "b1-155", "b1-157", "b1-225", "pa-005"].sort()
    );
    expect(shared.find((card) => card.id === "b1-225")?.count).toBe(1);
  });
});

describe("aggregateCards", () => {

  it("counts inclusions, percentages and copy distributions over all lists", () => {
    const rows = aggregateCards(
      [
        ["2:a", "1:b", "1:c"],
        ["1:a", "2:b"],
        ["2:a", "1:d"],
      ],
      resolve
    );
    expect(rows.map((row) => row.id)).toEqual(["a", "b", "c", "d"]);
    expect(rows[0]).toMatchObject({ inclusions: 3, percent: 100, copies: { 1: 1, 2: 2 }, group: "Pokemon" });
    expect(rows[1]).toMatchObject({ inclusions: 2, copies: { 1: 1, 2: 1 }, group: "Supporter" });
    expect(rows[2]).toMatchObject({ inclusions: 1, copies: { 1: 1 }, group: "Item" });
  });

  it("folds by the displayed percentage so a row that reads 10.0% stays visible", () => {
    expect(isFoldedCard(20 / 201 * 100)).toBe(false);
    expect(isFoldedCard(10)).toBe(false);
    expect(isFoldedCard(9.94)).toBe(true);
    expect(isFoldedCard(5)).toBe(true);
  });

  it("groups trainers by subtype and defaults unknown trainers to Other", () => {
    expect(cardGroupOf("Trainer", "Tool")).toBe("Tool");
    expect(cardGroupOf("Trainer", "Stadium")).toBe("Stadium");
    expect(cardGroupOf("Trainer", "Something")).toBe("Other");
    expect(cardGroupOf("Pokémon", "Fire")).toBe("Pokemon");
  });

  it("skips cards the catalogue cannot resolve and returns empty for no lists", () => {
    expect(aggregateCards([], resolve)).toEqual([]);
    expect(aggregateCards([["1:missing", "1:a"], ["1:a"]], resolve).map((row) => row.id)).toEqual(["a"]);
    expect(aggregateCards([["1:missing", "1:a"]], resolve)).toEqual([]);
  });

  it("reproduces the Hydreigon 20d published-list counts", () => {
    const hydreigonLists: string[][] = [
      ["2:b1-155", "2:b1-157", "1:b1-151", "1:b3-115", "2:pa-007", "2:b1-225", "1:a1-225", "1:a2-150", "2:b2-145", "2:pa-005", "2:a3-144", "2:b4-148"],
    ];
    const rows = aggregateCards(hydreigonLists, () => ({ supertype: "Pokémon", subtype: "Darkness" }));
    expect(rows).toHaveLength(12);
    expect(rows.find((row) => row.id === "b1-225")).toMatchObject({ inclusions: 1, percent: 100, copies: { 2: 1 } });
  });
});

describe("archetypeTotals", () => {
  it("weights win rate by games played, not by variant", () => {
    const totals = archetypeTotals(
      [
        { winRate: 0.6, totalGames: 100, share: 0.02, windowGames: 100 },
        { winRate: 0.4, totalGames: 900, share: 0.08, windowGames: 900 },
      ],
      10_000
    );
    expect(totals?.winRate).toBeCloseTo(0.42, 6);
    expect(totals?.totalGames).toBe(1000);
    expect(totals?.shareOfField).toBeCloseTo(0.1, 6);
    expect(totals?.variants).toBe(2);
  });

  it("matches the Hydreigon published totals", () => {
    const totals = archetypeTotals(
      [
        { winRate: 0.5468085106382978, totalGames: 470, share: 0.0554410080183276, windowGames: 242 },
        { winRate: 0.5357142857142857, totalGames: 168, share: 0.015120274914089347, windowGames: 66 },
      ],
      4365
    );
    expect(totals?.winRate).toBeCloseTo(0.5439, 3);
    expect(totals?.totalGames).toBe(638);
    expect(totals?.shareOfField).toBeCloseTo(0.0706, 3);
  });

  it("returns null when no variant carries a usable total", () => {
    expect(archetypeTotals([{ winRate: null, totalGames: null, share: null, windowGames: null }], 100)).toBeNull();
    expect(archetypeTotals([], 100)).toBeNull();
  });
});

describe("mostIncluded", () => {
  it("orders by count, highest first, and keeps the limit", () => {
    const cards = [
      { count: 1, id: "a" },
      { count: 2, id: "b" },
      { count: 1, id: "c" },
      { count: 2, id: "d" },
    ];
    expect(mostIncluded(cards, 3).map((card) => card.id)).toEqual(["b", "d", "a"]);
  });
});

describe("pickMatchups", () => {
  const live = new Set(["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta"]);
  const matchups = [
    { name: "alpha", winRate: 0.9, totalGames: 40 },
    { name: "beta", winRate: 0.8, totalGames: 20 },
    { name: "gamma", winRate: 0.6, totalGames: 19 },
    { name: "delta", winRate: 0.5, totalGames: 30 },
    { name: "epsilon", winRate: 0.3, totalGames: 30 },
    { name: "zeta", winRate: 0.1, totalGames: 30 },
    { name: "eta", winRate: 0.2, totalGames: 30 },
    { name: "self", winRate: 0.4, totalGames: 50 },
    { name: "not-live", winRate: 0.95, totalGames: 50 },
  ];

  it("takes three best and three worst, leaving out games at or below the minimum", () => {
    const { best, worst } = pickMatchups(matchups, "self", live, 20, 3);
    expect(best.map((m) => m.name)).toEqual(["alpha", "delta", "epsilon"]);
    expect(worst.map((m) => m.name)).toEqual(["zeta", "eta"]);
  });

  it("never lists one opponent as both a best and a worst matchup", () => {
    const { best, worst } = pickMatchups(
      [
        { name: "alpha", winRate: 0.9, totalGames: 30 },
        { name: "beta", winRate: 0.1, totalGames: 30 },
      ],
      "self",
      new Set(["alpha", "beta"]),
      20,
      3
    );
    expect(best.map((m) => m.name)).toEqual(["alpha", "beta"]);
    expect(worst.map((m) => m.name)).toEqual([]);
  });
});

describe("similarDecks", () => {
  const core = new Set(["a1-004", "b1-073", "b2b-007"]);

  it("ranks other hubs' decks by distinct shared cards and drops decks with none", () => {
    const decks = [
      deck("venusaur-ex-a1-004&bulbasaur-a1-001", ["a1-004", "a1-004", "b2b-007", "a1-001"]),
      deck("greninja-b1-073", ["b1-073"]),
      deck("zoroark-ex-b3-106", ["a1-001"]),
      deck("mega-greninja-ex-c1-042&greninja-a1-089", ["b2b-007", "b1-073"]),
    ];
    const similar = similarDecks(decks, core, "mega-greninja-ex", 3);
    expect(similar.map((entry) => [entry.deck.name, entry.shared])).toEqual([
      ["venusaur-ex-a1-004&bulbasaur-a1-001", 2],
      ["greninja-b1-073", 1],
    ]);
  });

  it("returns at most the limit", () => {
    const decks = [
      deck("alpha-a1-001", ["a1-004"]),
      deck("beta-a1-002", ["a1-004", "b1-073"]),
      deck("gamma-a1-003", ["b2b-007"]),
      deck("delta-a1-004", ["b1-073"]),
    ];
    expect(similarDecks(decks, core, "none", 3)).toHaveLength(3);
  });
});

describe("newestFirst", () => {
  it("orders variants by last sighting, newest first", () => {
    const ordered = newestFirst([
      record({ variant: "old", lastSeen: "2025-12-01" }),
      record({ variant: "new", lastSeen: "2026-03-01" }),
    ]);
    expect(ordered.map((entry) => entry.variant)).toEqual(["new", "old"]);
  });
});

describe("frozen era publishes", () => {
  const eras = [
    { id: "b4a", name: "Team Rocket", start: "2026-08-27", end: "2026-10-29" },
    { id: "c1", name: "Dual Fusion", start: "2026-10-29", end: null },
  ];

  it("lists every frozen publish era for a long-lived variant", () => {
    const frozen = record({
      variant: "altaria",
      firstSeen: "2025-12-01",
      lastSeen: "2026-12-11",
      eras: [
        { era: "b4a", date: "2026-10-27" },
        { era: "c1", date: "2026-12-11" },
      ],
    });
    expect(archiveErasForRecord(frozen, eras)).toEqual(["b4a", "c1"]);
    expect(visibleArchiveRecords([frozen], "c1", eras)).toEqual([frozen]);
  });

  it("keeps unmarked legacy records out of every frozen era", () => {
    const legacy = record({ variant: "legacy", firstSeen: "2026-09-01", lastSeen: "2026-12-11" });
    expect(archiveErasForRecord(legacy, eras)).toEqual([]);
    expect(visibleArchiveRecords([legacy], "b4a", eras)).toEqual([]);
    expect(visibleArchiveRecords([legacy], "c1", eras)).toEqual([]);
  });

  it("shows only the retained C1 Umbreon variant from the published hub", () => {
    const visible = visibleArchiveRecords(
      umbreonHub.variants,
      "c1",
      eras
    );
    expect(visible.map((entry) => entry.variant)).toEqual(["umbreon-c1-084&greninja-a1-089"]);
  });

  it("ignores era markers that are absent from the current era list", () => {
    const stale = record({
      variant: "stale",
      firstSeen: "2026-09-01",
      lastSeen: "2026-12-11",
      eras: [{ era: "removed-era", date: "2026-09-01" }, { era: "c1", date: "2026-12-11" }],
    });
    expect(archiveErasForRecord(stale, eras)).toEqual(["c1"]);
  });
});

describe("hubPeak", () => {
  it("returns the highest peak share and the date it was seen", () => {
    expect(
      hubPeak([
        record({ variant: "a", peakShare: 0.05, peakDate: "2025-11-01" }),
        record({ variant: "b", peakShare: 0.12, peakDate: "2026-10-29" }),
        record({ variant: "c" }),
      ])
    ).toEqual({ share: 0.12, date: "2026-10-29" });
  });

  it("returns null when no variant has a peak", () => {
    expect(hubPeak([record({ variant: "a" })])).toBeNull();
  });
});
