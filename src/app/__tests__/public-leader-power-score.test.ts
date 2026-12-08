/**
 * The shiny CTA's POKéMON destination comes from the public default feed. A
 * Power score that is missing, a numeric string or Infinity describes no
 * ranking, so it must not become the destination; 0 is a real score and stays
 * eligible. The feed boundary normalises those values and the selector refuses
 * anything that is not a finite number, so the two cannot disagree.
 */

import { describe, expect, it } from "vitest";
import { parseBestDecks } from "../deck-payload";
import { publicLeaderDeck } from "../../ads/public-leader";
import { rankedDecks } from "../ranked-deck";
import type { PipelinePartialDeck } from "../../types/pipeline-data";

const deck = (name: string, powerScore: unknown): Record<string, unknown> => ({
  name,
  lists: [{ cards: ["2:c1-010"], score: 1, strength: 1 }],
  popularity: 10,
  percentOfGames: 0.5,
  score: 0.5,
  expectedWinRate: 0.5,
  fieldCoverage: 1,
  powerScore,
  freqScore: 10,
  metaScore: null,
});

const feed = (rows: Record<string, unknown>[]) => parseBestDecks(rows, "best-decks.json");

describe("malformed Power scores cannot become the shiny CTA destination", () => {
  it("normalises a missing field, a numeric string and Infinity to unranked", () => {
    const parsed = feed([
      deck("missing-b1-001", undefined),
      deck("string-b1-002", "80"),
      deck("infinite-b1-003", Number.POSITIVE_INFINITY),
      deck("null-b1-004", null),
    ]);
    expect(parsed.map((entry) => entry.powerScore)).toEqual([null, null, null, null]);
    expect(publicLeaderDeck(parsed, null)).toBeNull();
  });

  it("keeps a real 0 eligible and picks the finite leader among malformed rows", () => {
    const parsed = feed([
      deck("missing-b1-001", undefined),
      deck("string-b1-002", "90"),
      deck("infinite-b1-003", Number.POSITIVE_INFINITY),
      deck("zero-b1-004", 0),
    ]);
    // 0 is a score: it is the only ranked deck, so it is the destination
    expect(publicLeaderDeck(parsed, null)?.id).toBe("zero-b1-004");
  });

  it("keeps the normal public leader and tie order over a mixed feed", () => {
    const parsed = feed([
      deck("malformed-b1-000", "100"),
      deck("alpha-b1-001", 70),
      deck("beta-b1-002", 70),
      deck("gamma-b1-003", 40),
      deck("nan-b1-004", Number.NaN),
    ]);
    expect(publicLeaderDeck(parsed, null)?.id).toBe("alpha-b1-001");
    // the parse boundary normalises only the score; ids come from the pipeline
    expect(parsed.filter((entry) => typeof entry.powerScore === "number").map((entry) => entry.name)).toEqual([
      "alpha-b1-001",
      "beta-b1-002",
      "gamma-b1-003",
    ]);
  });

  it("leaves no leader at all when every score is malformed", () => {
    const parsed = feed([
      deck("missing-b1-001", undefined),
      deck("string-b1-002", "50"),
      deck("infinite-b1-003", Number.NEGATIVE_INFINITY),
      deck("nan-b1-004", Number.NaN),
    ]);
    expect(rankedDecks(parsed)).toHaveLength(0);
    expect(publicLeaderDeck(parsed, null)).toBeNull();
  });

  it("refuses a malformed score that reached the selector without the parser", () => {
    // the selector is the second gate: a caller that skips the feed boundary
    // still cannot get a destination from a string, Infinity or no field
    const unparsed = [
      deck("string-b1-002", "90"),
      deck("infinite-b1-003", Number.POSITIVE_INFINITY),
      deck("missing-b1-001", undefined),
    ] as unknown as PipelinePartialDeck[];
    expect(publicLeaderDeck(unparsed, null)).toBeNull();
    const mixed = [deck("zero-b1-004", 0), ...unparsed] as unknown as PipelinePartialDeck[];
    expect(publicLeaderDeck(mixed, null)?.id).toBe("zero-b1-004");
  });

  it("keeps a shipped feed's null scores unranked and its real leader first", () => {
    // the checked-in default feed carries rows with no Power score; they must
    // stay unranked rather than becoming a destination
    const shipped = feed([
      deck("umbreon-ex-a4-112&umbreon-c1-084", null),
      deck("giratina-ex-a2b-035&mega-mewtwo-x-ex-c1-056", null),
      deck("charizard-c1-018", 100),
      deck("gengar-ex-c1-010", 60),
    ]);
    expect(publicLeaderDeck(shipped, null)?.id).toBe("charizard-c1-018");
    expect(rankedDecks(shipped)).toHaveLength(2);
  });
});
