import type { StoredDeck } from "./deck-store";
import getDeckName from "./get-deck-name";
import type { Deck } from "./types";

// Names every deck via getDeckName and returns the id-to-name lookup used to resolve results.
export const populateDeckNames = (
  decks: StoredDeck[]
) => {
  const idToName: Record<string, string> = {};
  const decksWithNames: Deck[] = [];

  for (const deck of decks) {
    const name = getDeckName(deck);
    idToName[deck.id] = name;
    decksWithNames.push({
      ...deck,
      name,
    });
  }

  return { decks: decksWithNames, idToName };
};
