import { expect, it } from "vitest";
import decks from "../../../public/data/best-decks.json";
import { resolveDeck } from "../deck-resolution";
import type { PipelinePartialDeck } from "../../types/pipeline-data";

it("resolves the actual refreshed promo deck's primary card", () => {
  const deck = decks.find((deck) => deck.name === "mega-mewtwo-y-ex-p-c-002&giratina-ex-a2b-035") as PipelinePartialDeck;
  expect(deck).toBeDefined();
  const resolved = resolveDeck(deck, deck.lists);
  console.log("QA refreshed icon identity", JSON.stringify({ name: deck.name, primary: resolved.iconPrimary?.id ?? null, secondary: resolved.iconSecondary?.id ?? null }));
  expect(resolved.iconPrimary?.id).toBe("pc-002");
});
