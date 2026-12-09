import { expect, it } from "vitest";
import decks from "../../../public/data/best-decks.json";
import type { PipelinePartialDeck } from "../../types/pipeline-data";
import { CARDS_BY_ID } from "../cards-api";
import { deckNameToIconIds } from "../deck-filters";
import { resolveDeck } from "../deck-resolution";

// A promo card names its set as p-<letter>: "…-p-c-002" is pc-002.
const PROMO_PART = /-p-([a-z])-(\d+)$/;
const promoIds = (name: string): string[] =>
  name.split("&").flatMap((part) => {
    const match = PROMO_PART.exec(part);
    return match ? [`p${match[1]}-${match[2]}`] : [];
  });

it("resolves the current promo deck's primary card icon", () => {
  const promoDecks = (decks as PipelinePartialDeck[]).filter((deck) => promoIds(deck.name).length > 0);
  // A cycle can ship no promo deck, and then no deck is invented to stand in for one.
  if (promoDecks.length === 0) return expect(promoDecks).toEqual([]);
  for (const deck of promoDecks) {
    const resolved = resolveDeck(deck, deck.lists);
    for (const id of promoIds(deck.name)) {
      expect(deckNameToIconIds(deck.name)).toContain(id);
      expect(CARDS_BY_ID.get(id)).toBeDefined();
      expect([resolved.iconPrimary?.id, resolved.iconSecondary?.id]).toContain(id);
    }
  }
});
