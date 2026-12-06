/**
 * The public default ranking's #1 eligible deck. Mirrors the public tier list's
 * inputs exactly: the DEFAULT_WINDOW feed, empty missing marks, the default
 * energy/ex/sort filters and the free deck amount — never the visitor's marks,
 * filters or a premium window. Ties resolve by the pipeline's stable order.
 */
import { buildDecks } from "../app/build-decks";
import { FREE_DECK_AMOUNT } from "../app/constants";
import { SortBy } from "../app/sort-by";
import { isRanked } from "../app/ranked-deck";
import type { FullDeckType } from "../app/deck-types";
import type { PipelinePartialDeck } from "../types/pipeline-data";

export const publicLeaderDeck = (
  rawDecks: PipelinePartialDeck[],
  latestExpansionId: string | null
): FullDeckType | null => {
  const decks = buildDecks(rawDecks, {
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
  // exists when some deck actually carries a Power score: a feed with no
  // ranked deck (a controlled feed failure, or an expansion window without
  // qualified data) has no leader to point at
  return decks.find(isRanked) ?? null;
};
