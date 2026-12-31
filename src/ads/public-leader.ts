/**
 * The public default ranking's #1 eligible deck. Mirrors the public tier list's
 * inputs exactly: the DEFAULT_WINDOW feed, empty missing marks, the default
 * energy/ex/sort filters and the free deck amount — never the visitor's marks,
 * filters or a premium window. Ties resolve by the pipeline's stable order.
 */
import { buildDecks } from "../app/build-decks";
import { FREE_DECK_AMOUNT } from "../app/constants";
import { SortBy } from "../app/sort-by";
import type { FullDeckType } from "../app/deck-types";
import type { PipelinePartialDeck } from "../types/pipeline-data";

interface PowerScoredDeck extends Omit<PipelinePartialDeck, "powerScore"> {
  powerScore?: unknown;
}

export const publicLeaderDeck = (
  rawDecks: readonly PowerScoredDeck[],
  latestExpansionId: string | null
): FullDeckType | null => {
  const decks = buildDecks(
    rawDecks.map((raw) => ({
      ...raw,
      powerScore: typeof raw.powerScore === "number" && Number.isFinite(raw.powerScore) ? raw.powerScore : null,
    })),
    {
    missingCounts: {},
    energy: null,
    includeEx: true,
    deckAmount: FREE_DECK_AMOUNT,
    sortBy: SortBy.POWER,
    latestExpansionId,
    latestExpansionCards: null,
    applyPairedTrim: true,
  });
  // the notice's POKéMON button targets the ranking's leader, which only
  // exists when some deck actually carries a usable Power score. This is the
  // selector that must refuse a malformed one: a missing field, a numeric
  // string and a non-finite value all describe no ranking, so none may become
  // the destination. 0 is a real score and stays eligible.
  const ranked = decks.filter(
    (deck): deck is typeof deck & { powerScore: number } =>
      typeof deck.powerScore === "number" && Number.isFinite(deck.powerScore)
  );
  return ranked[0] ?? null;
};
