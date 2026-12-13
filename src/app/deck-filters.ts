import { CARDS_BY_ID, attackCostsOf, type CardType } from "./cards-api";
import { parseDeckListRef } from "./card-ref";

export { deckNameToIconIds } from "../types/deck-name";

export const cardToId = (card: string): string => parseDeckListRef(card).id;

export const cardToCount = (card: string): number =>
  parseDeckListRef(card).count;

/** Cards and deck lists are versioned separately, so ids can fall out of step. */
export const findUnresolvedCardIds = (cards: string[]): string[] =>
  cards.map(cardToId).filter((id: string) => !CARDS_BY_ID.has(id));

/** Only for lists that passed findUnresolvedCardIds. */
const cardOf = (card: string): CardType =>
  CARDS_BY_ID.get(cardToId(card)) as CardType;

/** A card is capped at 2 copies, less whatever the user is missing. */
export const isAffordable = (
  cards: string[],
  missingCounts: Record<string, number>
): boolean => {
  for (const card of cards) {
    const id = cardToId(card);
    if (missingCounts[id]) {
      if (cardToCount(card) > 2 - missingCounts[id]) return false;
    }
  }
  return true;
};

/**
 * Tech printings whose attacks never dictate deck energy: the Greninja line
 * played as a splash, the Lightning Oricorio splash, and both Goomy printings.
 * Exempt by exact card id; ex attackers are never exempt.
 */
export const TECH_ENERGY_EXEMPT_IDS: ReadonlySet<string> = new Set([
  "a1-089",
  "a3-066",
  "b1-177",
  "b3b-048",
]);

const ENERGY_LETTER_BY_TYPE: Record<string, string> = {
  Grass: "G",
  Fire: "R",
  Water: "W",
  Lightning: "L",
  Psychic: "P",
  Fighting: "F",
  Darkness: "D",
  Metal: "M",
  Dragon: "Y",
  Colorless: "C",
};

/**
 * A list matches an energy filter when no Pokémon in it attacks with a
 * coloured cost outside that energy. Colourless symbols and free attacks
 * never block, so colourless basics on an evolution line (Eevee,
 * Swablu) pass. Trainers always pass.
 */
export const matchesEnergy = (
  cards: string[],
  energy: string | null
): boolean => {
  if (energy === null) return true;
  const letter = ENERGY_LETTER_BY_TYPE[energy];
  if (letter === undefined) return false;
  return cards.every((card: string) => {
    const cardData = cardOf(card);
    if (cardData.supertype === "Trainer") return true;
    if (TECH_ENERGY_EXEMPT_IDS.has(cardData.id)) return true;
    const ownLetters: string[] = [];
    for (const type of [cardData.type, cardData.type2]) {
      const own = type ? ENERGY_LETTER_BY_TYPE[type] : undefined;
      if (own) ownLetters.push(own);
    }
    const costs = attackCostsOf(cardData);
    return costs.every((cost: string) => {
      const coloured = [...new Set(cost.split("").filter((symbol) => symbol !== "C"))];
      if (coloured.length === 0) return true;
      if (coloured.every((symbol) => symbol === letter)) return true;
      return (
        ownLetters.includes(letter) &&
        coloured.every((symbol) => ownLetters.includes(symbol))
      );
    });
  });
};

export const matchesExFilter = (
  cards: string[],
  includeEx: boolean
): boolean => {
  if (includeEx) return true;
  return cards.every((card: string) => {
    const cardData = cardOf(card);
    return cardData.supertype === "Trainer" || !cardData.ex;
  });
};

export const hasEnoughLatestExpansionCards = (
  cards: string[],
  latestExpansionId: string | null,
  required: number | null
): boolean => {
  if (required === null || latestExpansionId === null) return true;

  let count = 0;
  for (const card of cards) {
    if (cardToId(card).split("-")[0] === latestExpansionId) {
      count += cardToCount(card);
    }
  }
  return count >= required;
};
