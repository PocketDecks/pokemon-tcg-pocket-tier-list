import type { CardType } from "./cards-api";
import { countById } from "./deck-diff";

export interface ComparedCard {
  card: CardType;
  countA: number;
  countB: number;
}

export interface DeckCardDiff {
  shared: ComparedCard[];
  onlyA: ComparedCard[];
  onlyB: ComparedCard[];
}

export interface MatchupRow {
  name: string;
  winRate: number;
  totalGames: number;
}

export interface WinRateSample {
  winRate: number;
  games: number;
}

const byCardOrder = (a: ComparedCard, b: ComparedCard): number => {
  const nameOrder = a.card.name.localeCompare(b.card.name);
  return nameOrder === 0 ? a.card.id.localeCompare(b.card.id) : nameOrder;
};

/** Splits two deck lists into the cards they share and the cards each one runs alone. */
export const compareDeckCards = (cardsA: CardType[], cardsB: CardType[]): DeckCardDiff => {
  const countsA = countById(cardsA);
  const countsB = countById(cardsB);
  const byId = new Map<string, CardType>();
  for (const card of cardsA) if (!byId.has(card.id)) byId.set(card.id, card);
  for (const card of cardsB) if (!byId.has(card.id)) byId.set(card.id, card);

  const shared: ComparedCard[] = [];
  const onlyA: ComparedCard[] = [];
  const onlyB: ComparedCard[] = [];

  for (const [id, card] of byId) {
    const countA = countsA.get(id) ?? 0;
    const countB = countsB.get(id) ?? 0;
    const entry = { card, countA, countB };
    if (countA > 0 && countB > 0) shared.push(entry);
    else if (countA > 0) onlyA.push(entry);
    else onlyB.push(entry);
  }

  return {
    shared: shared.sort(byCardOrder),
    onlyA: onlyA.sort(byCardOrder),
    onlyB: onlyB.sort(byCardOrder),
  };
};

/** The win rate one deck posts against another, from the matchup rows keyed by the first deck. */
export const headToHead = (
  matchupsByName: Record<string, readonly MatchupRow[] | undefined> | null,
  from: string,
  to: string
): WinRateSample | null => {
  const rows = matchupsByName && Object.hasOwn(matchupsByName, from)
    ? matchupsByName[from]
    : undefined;
  const row = rows?.find((entry) => entry.name === to);
  if (!row || row.totalGames <= 0) return null;
  return { winRate: row.winRate, games: row.totalGames };
};

/** The all-opponent win rate a deck posts across the window. */
export const overallWinRate = (
  matchupsByName: Record<string, readonly MatchupRow[] | undefined> | null,
  deckName: string
): WinRateSample | null => headToHead(matchupsByName, deckName, "Total");
