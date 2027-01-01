import { buildShareContextLine } from "./share-context";
import type { ShareOverviewModel } from "./share-overview";
import type { ResolvedDeck } from "./deck-resolution";
import type { MatchupType } from "./deck-types";
import { MIN_MATCHUP_GAMES } from "./config";
import { oneSwapAlternatives, countById } from "./deck-diff";
import { uniqueCardsById } from "./unique-cards";
import { deckDisplayName, variantDisplayName } from "./deck-display";
import type { WindowId } from "../types/meta-windows";

interface BuildShareModelArgs {
  t: (key: string, options?: Record<string, string>) => string;
  language: string;
  window: WindowId;
  deck: ResolvedDeck;
  deckName: string;
  tierLabel: string | null;
  tierColour: string | null;
  winRate: number | null;
  metaShare: number | null;
  games: number | null;
  matchups: MatchupType[] | undefined;
  matchupsError: unknown;
  deckMap?: Map<string, ResolvedDeck>;
}

const byText = (a: string, b: string): number => a.localeCompare(b);

export const buildShareModel = ({
  t,
  language,
  window,
  deck,
  deckName,
  tierLabel,
  tierColour,
  winRate,
  metaShare,
  games,
  matchups,
  matchupsError,
  deckMap,
}: BuildShareModelArgs): ShareOverviewModel => {
  const uniqueCards = uniqueCardsById(deck.bestList.cards);
  const cardCounts = countById(deck.bestList.cards);
  const eligible = (matchups ?? []).filter(
    (m) => m && m.name !== "Total" && m.totalGames > MIN_MATCHUP_GAMES
  );
  const strong = eligible
    .filter((m) => m.winRate > 0.6)
    .sort((a, b) => b.winRate - a.winRate || byText(a.name, b.name))
    .slice(0, 10)
    .map((m) => ({
      name: variantDisplayName(m.name, deckMap?.get(m.name)),
      winRate: m.winRate,
    }));
  const weak = eligible
    .filter((m) => m.winRate < 0.4)
    .sort((a, b) => a.winRate - b.winRate || byText(a.name, b.name))
    .slice(0, 10)
    .map((m) => ({
      name: variantDisplayName(m.name, deckMap?.get(m.name)),
      winRate: m.winRate,
    }));

  return {
    deckName,
    tierLabel,
    tierColour,
    winRate: matchupsError ? null : winRate,
    metaShare,
    games,
    cards: uniqueCards.map((card) => ({
      name: card.name,
      count: cardCounts.get(card.id) ?? 0,
      image: card.image,
    })),
    alternatives: oneSwapAlternatives(deck.bestList, deck.lists, 3).map(({ diff }) => ({
      removed: diff.removed[0]?.name ?? "",
      added: diff.added[0]?.name ?? "",
      removedCount: diff.removed.length,
      addedCount: diff.added.length,
    })),
    strong,
    weak,
    contextLine: buildShareContextLine(t, language, window),
  };
};

export const shareDeckDisplayName = (deck: ResolvedDeck): string => deckDisplayName(deck);
