import { expect, it } from "vitest";
import decks from "../../../public/data/best-decks.json";
import type { PipelinePartialDeck } from "../../types/pipeline-data";
import { CARDS_BY_ID } from "../cards-api";
import { deckNameToIconIds } from "../deck-filters";
import { resolveDeck } from "../deck-resolution";

// A promo card names its set as p-<letter>: "…-p-c-002" is pc-002.
const PROMO_PART = /-p-([a-z])-(\d+)$/;

it("resolves the current promo deck's primary card icon", () => {
  // the prefix rule this case rests on, pinned against a fixed name so a cycle
  // that ships no promo deck still proves the derivation
  const fixture = deckNameToIconIds("mega-mewtwo-y-ex-p-c-002&giratina-ex-a2b-035");
  expect(fixture).toEqual(["pc-002", "a2b-035"]);
  expect(CARDS_BY_ID.get(fixture[0])?.set).toBe("pc");

  const promoDecks = (decks as PipelinePartialDeck[]).filter((deck) =>
    deck.name.split("&").some((part) => PROMO_PART.test(part))
  );
  // A cycle can ship no promo deck, and then no deck is invented to stand in for one.
  if (promoDecks.length === 0) return expect(promoDecks).toEqual([]);
  for (const deck of promoDecks) {
    const ids = deckNameToIconIds(deck.name);
    const resolved = resolveDeck(deck, deck.lists);
    // the icons are positional: primary answers for the first name part, secondary
    // for the second, so a promo card in either position lands in its own slot
    expect(resolved.iconPrimary?.id).toBe(ids[0]);
    expect(resolved.iconSecondary?.id ?? null).toBe(ids[1] ?? null);
    deck.name.split("&").forEach((part, index) => {
      const match = PROMO_PART.exec(part);
      if (!match) return;
      const id = `p${match[1]}-${match[2]}`;
      expect(ids[index]).toBe(id);
      expect(CARDS_BY_ID.get(id)).toBeDefined();
      expect([resolved.iconPrimary?.id, resolved.iconSecondary?.id]).toContain(id);
    });
  }
});
