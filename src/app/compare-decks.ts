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

export interface MatchupComparisonRow {
  opponent: string;
  a: WinRateSample | null;
  b: WinRateSample | null;
  /** The opponent's slice of the ranked field, or null when the field has no entry for it. */
  share: number | null;
}

/** Reads a deck's meta share out of the published share map. */
export const metaShareOf = (
  shares: Record<string, { share: number } | undefined> | null,
  deckName: string
): number | null => {
  const entry = shares ? shares[deckName] : undefined;
  return typeof entry?.share === "number" ? entry.share : null;
};

const sampleFor = (
  matchupsByName: Record<string, readonly MatchupRow[] | undefined> | null,
  from: string,
  opponent: string
): WinRateSample | null => headToHead(matchupsByName, from, opponent);

/**
 * The heaviest matchups across two decks: opponents ranked by their slice of the
 * field first, carrying both win rates when they exist and null where a deck has
 * no sample. Ranking by share keeps a big opponent in the list even when neither
 * deck has played it, so a missing sample never promotes a smaller one.
 */
export const compareMatchupProfiles = (
  matchupsByName: Record<string, readonly MatchupRow[] | undefined> | null,
  from: string,
  to: string,
  shares: Record<string, { share: number } | undefined> | null = null,
  limit = 6
): MatchupComparisonRow[] => {
  if (!matchupsByName) return [];
  const opponents = new Set<string>();
  for (const name of [from, to]) {
    const rows = Object.hasOwn(matchupsByName, name) ? matchupsByName[name] : undefined;
    for (const row of rows ?? []) {
      if (row.name === "Total" || row.name === from || row.name === to) continue;
      opponents.add(row.name);
    }
  }
  for (const name of Object.keys(shares ?? {})) {
    if (name === from || name === to || name === "Total") continue;
    opponents.add(name);
  }

  return [...opponents]
    .map((opponent) => ({
      opponent,
      a: sampleFor(matchupsByName, from, opponent),
      b: sampleFor(matchupsByName, to, opponent),
      share: metaShareOf(shares, opponent),
    }))
    .sort((left, right) => {
      const byShare = (right.share ?? -1) - (left.share ?? -1);
      if (byShare !== 0) return byShare;
      const leftGames = (left.a?.games ?? 0) + (left.b?.games ?? 0);
      const rightGames = (right.a?.games ?? 0) + (right.b?.games ?? 0);
      return rightGames - leftGames || left.opponent.localeCompare(right.opponent);
    })
    .slice(0, limit);
};
