export interface ShareOverviewMatchup {
  name: string;
  winRate: number;
}

export interface ShareOverviewAlternative {
  removed: string;
  added: string;
}

export interface ShareOverviewModel {
  deckName: string;
  tierLabel: string | null;
  tierColour: string | null;
  winRate: number | null;
  metaShare: number | null;
  games: number | null;
  alternatives: ShareOverviewAlternative[];
  strong: ShareOverviewMatchup[];
  weak: ShareOverviewMatchup[];
}

export interface ShareOverviewLabels {
  winRate: string;
  metaShare: string;
  games: string;
  alternatives: string;
  strong: string;
  weak: string;
}

export interface ShareOverviewLines {
  stats: { label: string; value: string }[];
  alternatives: string[];
  strong: string[];
  weak: string[];
}

const pct = (value: number): string => `${Math.round(value * 100)}%`;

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
    alternatives: model.alternatives
      .slice(0, 3)
      .map(({ removed, added }) => `− ${removed}  →  + ${added}`),
    strong: model.strong.slice(0, 2).map(({ name, winRate }) => `${pct(winRate)}  ${name}`),
    weak: model.weak.slice(0, 2).map(({ name, winRate }) => `${pct(winRate)}  ${name}`),
  };
};
