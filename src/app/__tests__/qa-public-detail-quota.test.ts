import { expect, it } from "vitest";
import raw from "../../../public/data/best-decks.json";
import type { PipelinePartialDeck } from "../../types/pipeline-data";
import { DEFAULT_WINDOW } from "../../types/meta-windows";
import { buildDecks } from "../build-decks";
import { FREE_DECK_AMOUNT } from "../constants";
import { SortBy } from "../sort-by";
import { deckNameToIconIds } from "../deck-filters";
import { rawDeckId, resolveDeckDetail } from "../deck-resolution";
import { DECK_ARCHIVE, archiveForHub } from "../deck-archive";
import { premiumWindowsForSlug } from "../premium-deck-slugs";
import { resolveDeckRoute } from "../../pages/deck/resolve-deck-route";

it("keeps a current public promo detail reachable outside the tier-list quota", () => {
  const decks = raw as PipelinePartialDeck[];
  const options = { missingCounts: {}, energy: null, includeEx: true, deckAmount: FREE_DECK_AMOUNT, sortBy: SortBy.POWER, latestExpansionId: null, latestExpansionCards: null, applyPairedTrim: true };
  const filtered = buildDecks(decks, options);
  const unlimited = buildDecks(decks, { ...options, deckAmount: decks.length });
  const offered = new Set(filtered.map((deck) => deck.id));
  // The app takes current ids from the raw payload, so a deck the quota drops is still current.
  const currentDeckIds = decks.map(rawDeckId);
  const routeFor = (id: string, decksOffered: typeof filtered) => resolveDeckRoute({ deckId: id, status: "ready", decks: decksOffered, isPremium: false, premiumWindows: premiumWindowsForSlug(id), window: DEFAULT_WINDOW, switchedFor: null, entryHub: DECK_ARCHIVE.find((row) => row.variant === id)?.hub ?? null, hubHasDecks: archiveForHub(id).length > 0, currentDeckIds, hasResolvableDetail: resolveDeckDetail(decks, id, {}) !== null });
  const beyondQuota = unlimited.filter((deck) => !offered.has(deck.id) && premiumWindowsForSlug(deck.id).length === 0);
  // the target is chosen by quota membership and promo shape, never by whether its
  // detail happens to resolve: a resolver regression must fail this case, not pick
  // a different deck and pass
  const target = beyondQuota.find((deck) => deckNameToIconIds(deck.name).some((icon) => icon.startsWith("p"))) ?? beyondQuota[0];
  // A cycle can fit its whole public field inside the quota, and then no detail sits
  // beyond it. None is invented for that case.
  if (target === undefined) return expect(beyondQuota).toEqual([]);
  expect(resolveDeckDetail(decks, target.id, {})).not.toBeNull();
  expect(currentDeckIds).toContain(target.id);
  expect(routeFor(target.id, filtered).kind).toBe("detail");
  expect(routeFor(target.id, unlimited).kind).toBe("detail");
});
