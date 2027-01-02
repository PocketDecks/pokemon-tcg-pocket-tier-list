// Deck Power metrics, modelled on the Vicious Syndicate Data Reaper Report.
//
// Power Score answers "if you queued 100 games with this deck against the
// current field, how many would you win", rescaled so that an even win rate
// reads as exactly 50 and the best deck in the field reads as 100. Frequency
// Score is play rate against the most-played deck. Meta Score is the simple
// average of the two, as VS publishes it.
//
// Matchup rates and field share both describe the qualified population of the
// caller's window; performance is weighted by each opponent's share of it.
//
// Pure by design. No file reads, no dates, no globals, so every number here
// is reproducible from its inputs and the tests never depend on a scrape.
import type { PipelineMatchupEntry } from "../../../src/types/pipeline-data";
import {
  MATCHUP_PRIOR_GAMES,
  MIN_FIELD_COVERAGE,
  MIN_MATCHUP_GAMES,
} from "../settings";

export interface DeckPowerInput {
  name: string;
  /** The deck's qualified-population matchup rows, including the synthetic Total row. */
  matchups: PipelineMatchupEntry[];
  /** Qualified games captured in the caller's window. */
  windowGames: number;
  /** Whether this deck may set the Power Score scale maximum. Defaults to true. */
  includeInScale?: boolean;
}

export interface DeckPowerResult {
  name: string;
  /** 0..1 win rate against the field, always present. */
  expectedWinRate: number;
  /** 0..1 share of the window's qualified field this deck has usable matchup data against. */
  fieldCoverage: number;
  /** 0..100, or null when fieldCoverage is below MIN_FIELD_COVERAGE. */
  powerScore: number | null;
  /** 0..100 against the most-played deck, always present. */
  freqScore: number;
  /** (powerScore + freqScore) / 2, or null when unranked. */
  metaScore: number | null;
}

/**
 * Rescales an expected win rate onto the VS Power Score.
 *
 * The best deck in the field is fixed at 100 and the zero point at
 * `1 - maxExpectedWinRate`, which places an even win rate on exactly 50.
 * Returns 50 when no deck is above even, since the span would be zero or
 * negative and the scale would invert.
 */
export const toPowerScale = (
  expectedWinRate: number,
  maxExpectedWinRate: number
): number => {
  const span = 2 * maxExpectedWinRate - 1;
  if (span <= 0) return 50;
  const zeroPoint = 1 - maxExpectedWinRate;
  const scaled = (100 * (expectedWinRate - zeroPoint)) / span;
  return Math.max(0, Math.min(100, scaled));
};

export const buildDeckPower = (inputs: DeckPowerInput[]): DeckPowerResult[] => {
  if (!inputs.length) return [];

  const totalWindowGames = inputs.reduce((sum, d) => sum + d.windowGames, 0);
  const windowShare = new Map(
    inputs.map((d) => [d.name, totalWindowGames > 0 ? d.windowGames / totalWindowGames : 0])
  );
  const maxWindowGames = Math.max(...inputs.map((d) => d.windowGames));

  const partial = inputs.map((deck) => {
    const rows = deck.matchups.filter(
      (row) =>
        row.name !== "Total" &&
        row.totalGames >= MIN_MATCHUP_GAMES &&
        windowShare.has(row.name)
    );

    // Coverage conditions the weights below on what MIN_FIELD_COVERAGE gates.
    const fieldCoverage = rows.reduce(
      (sum, row) => sum + (windowShare.get(row.name) ?? 0),
      0
    );

    // Each matchup is pulled toward 50% by its own sample, so a thin row
    // cannot swing the result. Weighted by how common that opponent is.
    const weighted = rows.reduce((sum, row) => {
      const wins = row.winRate * row.totalGames;
      const smoothed =
        (wins + MATCHUP_PRIOR_GAMES * 0.5) /
        (row.totalGames + MATCHUP_PRIOR_GAMES);
      return sum + (windowShare.get(row.name) ?? 0) * smoothed;
    }, 0);

    return {
      name: deck.name,
      expectedWinRate: fieldCoverage > 0 ? weighted / fieldCoverage : 0.5,
      fieldCoverage,
      freqScore: maxWindowGames > 0 ? (100 * deck.windowGames) / maxWindowGames : 0,
      ranked: fieldCoverage >= MIN_FIELD_COVERAGE,
      includeInScale: deck.includeInScale !== false,
    };
  });

  // The scale is set by the best RANKED deck, so a thin deck with a freak
  // win rate cannot stretch everyone else's Power Score toward zero.
  // Unpublished buckets stay in the shares and coverage above but never
  // set the maximum, so they cannot drag published decks down either.
  const ranked = partial.filter((d) => d.ranked && d.includeInScale);
  const maxExpectedWinRate = ranked.length
    ? Math.max(...ranked.map((d) => d.expectedWinRate))
    : 0;

  return partial.map(({ ranked: isRanked, includeInScale: _includeInScale, ...deck }) => {
    const powerScore = isRanked
      ? toPowerScale(deck.expectedWinRate, maxExpectedWinRate)
      : null;
    return {
      ...deck,
      powerScore,
      metaScore: powerScore === null ? null : (powerScore + deck.freqScore) / 2,
    };
  });
};
