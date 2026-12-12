export interface ShareOverviewMatchup {
  name: string;
  winRate: number;
}

export interface ShareOverviewAlternative {
  removed: string;
  added: string;
  removedCount?: number;
  addedCount?: number;
}

export interface ShareOverviewCard {
  name: string;
  count: number;
  image: string;
}

export interface ShareOverviewModel {
  deckName: string;
  tierLabel: string | null;
  tierColour: string | null;
  winRate: number | null;
  metaShare: number | null;
  games: number | null;
  cards: ShareOverviewCard[];
  alternatives: ShareOverviewAlternative[];
  strong: ShareOverviewMatchup[];
  weak: ShareOverviewMatchup[];
  contextLine: string | null;
}

export const buildShareText = (deckName: string, origin: string, href: string): string => {
  const [pathPart, queryPart] = href.split("?");
  const page = queryPart === undefined ? `${origin}${pathPart}/` : `${origin}${pathPart}/?${queryPart}`;
  return `${deckName}\n${page}`;
};

export const BLUESKY_IMAGE_MAX_BYTES = 2_000_000;

export const buildShareAltText = (model: ShareOverviewModel, labels: ShareOverviewLabels): string => {
  const lines = shareOverviewLines(model, labels);
  const parts = [model.deckName];
  if (lines.contextLine !== null && lines.contextLine !== "") parts.push(lines.contextLine);
  for (const stat of lines.stats) parts.push(`${stat.label} ${stat.value}`);
  parts.push(`${labels.cards} ${lines.cards.reduce((total, card) => total + card.count, 0)}`);
  return parts.join(". ");
};

export interface ShareOverviewLabels {
  winRate: string;
  metaShare: string;
  games: string;
  alternatives: string;
  strong: string;
  weak: string;
  cards: string;
}

export interface ShareOverviewLines {
  stats: { label: string; value: string }[];
  cards: ShareOverviewCard[];
  alternatives: string[];
  strong: string[];
  weak: string[];
  contextLine: string | null;
}

const pct = (value: number): string => `${Math.round(value * 100)}%`;

/** Collapses repeats into counts and orders the heaviest lines first. */
export const shareCardRows = (cards: ShareOverviewCard[]): ShareOverviewCard[] => {
  const byKey = new Map<string, ShareOverviewCard>();
  for (const card of cards) {
    const key = `${card.image}\n${card.name}`;
    const held = byKey.get(key);
    if (held === undefined) {
      byKey.set(key, { ...card });
    } else {
      held.count += card.count;
    }
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
};

/** The text a share card carries, kept away from the canvas so it can be checked. */
export const shareOverviewLines = (
  model: ShareOverviewModel,
  labels: ShareOverviewLabels
): ShareOverviewLines => {
  const stats: { label: string; value: string }[] = [];
  if (model.winRate !== null) {
    stats.push({ label: labels.winRate, value: `${Math.round(model.winRate * 100)}%` });
  }
  if (model.metaShare !== null) {
    stats.push({ label: labels.metaShare, value: `${(model.metaShare * 100).toFixed(1)}%` });
  }
  if (model.games !== null) {
    stats.push({ label: labels.games, value: model.games.toLocaleString() });
  }

  return {
    stats,
    cards: shareCardRows(model.cards),
    alternatives: model.alternatives
      .slice(0, 10)
      .map(({ removed, added, removedCount, addedCount }) => {
        const removedText =
          removedCount !== undefined && removedCount > 1 ? `${removed} ×${removedCount}` : removed;
        const addedText =
          addedCount !== undefined && addedCount > 1 ? `${added} ×${addedCount}` : added;
        return `− ${removedText}  →  + ${addedText}`;
      }),
    strong: model.strong.slice(0, 10).map(({ name, winRate }) => `${pct(winRate)}  ${name}`),
    weak: model.weak.slice(0, 10).map(({ name, winRate }) => `${pct(winRate)}  ${name}`),
    contextLine: model.contextLine,
  };
};
