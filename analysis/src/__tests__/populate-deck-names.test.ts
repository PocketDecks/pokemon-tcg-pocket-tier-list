import { populateDeckNames } from "../utils/populate-deck-names";
import type { StoredDeck } from "../utils/deck-store";
import type { Deck } from "../utils/types";
import { UNMATCHED_DECK } from "../utils/get-deck-name";

vi.mock("../utils/get-deck-name", () => ({
  __esModule: true,
  default: vi.fn(),
  UNMATCHED_DECK: "unmatched-deck",
}));

import getDeckName from "../utils/get-deck-name";
import { vi } from "vitest";

const mockDeck: Deck = {
  id: "test-id",
  cards: [],
  pokemon: 0,
  differentPokemon: 0,
  winCount: 0,
  lossCount: 0,
  totalGames: 0,
  date: new Date().toISOString(),
  tournamentExPercent: 0,
  noTrainerPercent: 0,
  wins: [],
  losses: [],
  name: "Test Deck",
};

describe("populateDeckNames", () => {
  beforeEach(() => {
    vi.mocked(getDeckName).mockReset();
  });

  it("should populate deck names and create idToName mapping", () => {
    vi.mocked(getDeckName).mockImplementation(
      (deck: StoredDeck) => (deck.id === "valid-id" ? "Test Deck Name" : UNMATCHED_DECK)
    );
    const validDeck: Deck = {
      ...mockDeck,
      id: "valid-id",
    };
    const unnamedDeck: Deck = {
      ...mockDeck,
      id: "unnamed-id",
    };
    const decks = [validDeck, unnamedDeck];

    const { decks: resultDecks, idToName } = populateDeckNames(decks);

    expect(resultDecks).toHaveLength(2);
    expect(resultDecks[0].name).toBe("Test Deck Name");
    expect(idToName).toEqual({
      "valid-id": "Test Deck Name",
      "unnamed-id": UNMATCHED_DECK,
    });
  });

  it("keeps decks whose name resolves to the unnamed sentinel", () => {
    vi.mocked(getDeckName).mockImplementation(() => UNMATCHED_DECK);
    const unnamedDeck1: Deck = {
      ...mockDeck,
      id: "unnamed-id-1",
    };
    const unnamedDeck2: Deck = {
      ...mockDeck,
      id: "unnamed-id-2",
    };
    const decks = [unnamedDeck1, unnamedDeck2];

    const { decks: resultDecks, idToName } = populateDeckNames(decks);

    expect(resultDecks).toHaveLength(2);
    expect(idToName).toEqual({
      "unnamed-id-1": UNMATCHED_DECK,
      "unnamed-id-2": UNMATCHED_DECK,
    });
  });

  it("keeps a deck that matches no pairing, filed under UNMATCHED_DECK", () => {
    // getDeckName never returns null; the unnamed bucket is a real name. A
    // truthiness guard here would silently drop these decks if the sentinel
    // ever became falsy.
    vi.mocked(getDeckName).mockImplementation(
      (deck: StoredDeck) => (deck.id === "valid-id" ? "Test Deck Name" : UNMATCHED_DECK)
    );
    const deck = { ...mockDeck, id: "unmatched-id" };
    const { decks, idToName } = populateDeckNames([deck]);
    expect(decks).toHaveLength(1);
    expect(idToName[deck.id]).toBe(UNMATCHED_DECK);
  });
});
