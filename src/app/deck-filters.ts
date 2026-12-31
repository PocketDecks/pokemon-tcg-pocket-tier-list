import { CARDS_BY_ID, attackCostsOf } from "./cards-api";
import type { CardType } from "./cards-api";
import { parseDeckListRef } from "./card-ref";

export { deckNameToIconIds } from "../types/deck-name";

export const cardToId = (card: string): string => parseDeckListRef(card).id;

export const cardToCount = (card: string): number =>
  parseDeckListRef(card).count;

/** Cards and deck lists are versioned separately, so ids can fall out of step. */
export const findUnresolvedCardIds = (cards: string[]): string[] =>
  cards.flatMap((card) => {
    const id = cardToId(card);
    return CARDS_BY_ID.has(id) ? [] : [id];
  });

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

const ALL_ENERGY_TYPES = [
  "Grass",
  "Fire",
  "Water",
  "Lightning",
  "Psychic",
  "Fighting",
  "Darkness",
  "Metal",
  "Dragon",
  "Colorless",
];

interface EnergyLetterByType {
  [energy: string]: string;
}

const ENERGY_LETTER_BY_TYPE: EnergyLetterByType = {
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
    const costs = attackCostsOf(cardData);
    return costs.every((cost: string) => {
      const coloured = [...new Set(cost.split("").filter((symbol) => symbol !== "C"))];
      if (coloured.length === 0) return true;
      return coloured.every((symbol) => symbol === letter);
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

export type TypeFilterMode = "include" | "exclude";

/**
 * Pokémon type filter over printed types. Trainers carry no type and pass
 * every type filter. Include means at least one listed Pokémon has the
 * printed type (either subtype counts). Exclude means no listed Pokémon
 * has it.
 */
export const matchesTypeFilter = (
  cards: string[],
  type: string | null,
  mode: TypeFilterMode
): boolean => {
  if (type === null) return true;
  const has = cards.some((card: string) => {
    const cardData = cardOf(card);
    if (cardData.supertype === "Trainer") return false;
    return cardData.type === type || cardData.type2 === type;
  });
  return mode === "include" ? has : !has;
};

/**
 * Built-on energy filter, stricter than the attacking-cost filter: every
 * Pokémon in the list must carry the selected printed energy type
 * (either subtype counts), so the deck can be played on that energy alone.
 * Trainers pass. Tech exemptions apply only where a card attacks with the
 * selected energy or colourless only; the rule is tested per printing below.
 */
export const matchesBuiltOnEnergy = (
  cards: string[],
  energy: string | null
): boolean => {
  if (energy === null) return true;
  const letter = ENERGY_LETTER_BY_TYPE[energy];
  if (letter === undefined) return false;
  return cards.every((card: string) => {
    const cardData = cardOf(card);
    if (cardData.supertype === "Trainer") return true;
    const attackCosts = attackCostsOf(cardData);
    const paysOnlyInEnergy = attackCosts.every((cost: string) => {
      const coloured = [...new Set(cost.split("").filter((symbol) => symbol !== "C"))];
      return coloured.every((symbol) => symbol === letter);
    });
    if (TECH_ENERGY_EXEMPT_IDS.has(cardData.id)) return paysOnlyInEnergy;
    if (cardData.type === energy || cardData.type2 === energy) return paysOnlyInEnergy;
    return false;
  });
};

const resolvableLists = (lists: readonly string[][]): string[][] =>
  lists.filter((cards: string[]) => findUnresolvedCardIds(cards).length === 0);

export const attackingEnergiesForLists = (lists: readonly string[][]): string[] => {
  const eligible = resolvableLists(lists);
  return ALL_ENERGY_TYPES.filter(
    (type) =>
      type !== "Dragon" &&
      type !== "Colorless" &&
      eligible.some((cards) => matchesEnergy(cards, type))
  );
};

export const builtOnEnergiesForLists = (lists: readonly string[][]): string[] => {
  const eligible = resolvableLists(lists);
  return ALL_ENERGY_TYPES.filter(
    (type) =>
      type !== "Metal" &&
      type !== "Colorless" &&
      eligible.some((cards) => matchesBuiltOnEnergy(cards, type))
  );
};

export const pokemonTypesForLists = (lists: readonly string[][]): string[] => {
  const eligible = resolvableLists(lists);
  return ALL_ENERGY_TYPES.filter((type) =>
    eligible.some((cards) => matchesTypeFilter(cards, type, "include"))
  );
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
