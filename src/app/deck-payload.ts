import type {
  MetaShareEntry,
  PipelineMatchupData,
  PipelineMetaShare,
  PipelinePartialDeck,
} from "../types/pipeline-data";
import type { MatchupType } from "./deck-types";
import { isJsonObject } from "./json";
import type { JsonObject } from "./json";
import { windowDataFile } from "../types/meta-windows";
import type { WindowId } from "../types/meta-windows";
import {
  loadTieredArtefact,
  loadWindowArtefact,
} from "./meta-window";
import type { ArtefactTier } from "./meta-window";

const isRecord = isJsonObject;

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const isDeckList = (list: unknown): boolean =>
  isRecord(list) &&
  Array.isArray(list.cards) &&
  list.cards.every((card) => typeof card === "string") &&
  isFiniteNumber(list.score) &&
  isFiniteNumber(list.strength);

/** A Power score the ranking may use: a finite number, or null for unranked.
 * A missing field, a numeric string and Infinity all describe no score, so
 * they normalise to null at the feed boundary rather than reaching a selector
 * that would treat them as ranked. 0 is a real score. */
const toPowerScore = (value: unknown): number | null => (isFiniteNumber(value) ? value : null);

const isPartialDeck = (deck: unknown): deck is PipelinePartialDeck =>
  isRecord(deck) &&
  typeof deck.name === "string" &&
  Array.isArray(deck.lists) &&
  deck.lists.every(isDeckList) &&
  isFiniteNumber(deck.popularity) &&
  isFiniteNumber(deck.percentOfGames);

export const parseBestDecks = (
  data: unknown,
  file: string
): PipelinePartialDeck[] => {
  if (!Array.isArray(data) || !data.every(isPartialDeck)) {
    throw new Error(`${file} has an unexpected shape`);
  }
  return data.map((deck) => ({ ...deck, powerScore: toPowerScore(deck.powerScore) }));
};

export const fetchBestDecks = async (
  window: WindowId
): Promise<PipelinePartialDeck[]> =>
  parseBestDecks(
    await loadWindowArtefact("best-decks", window),
    windowDataFile("best-decks", window)
  );

const isOptional = (value: unknown, check: (value: unknown) => boolean): boolean =>
  value === undefined || check(value);

const isString = (value: unknown): value is string => typeof value === "string";

const isMetaShareEntry = (entry: unknown): entry is MetaShareEntry =>
  isRecord(entry) &&
  isString(entry.name) &&
  isFiniteNumber(entry.share) &&
  isFiniteNumber(entry.windowGames) &&
  isOptional(entry.sharePrev, isFiniteNumber) &&
  isOptional(entry.delta, isFiniteNumber) &&
  isOptional(entry.firstSeen, isString) &&
  isOptional(entry.isNew, (value) => typeof value === "boolean");

const isMetaShareEntryArray = (value: unknown): value is MetaShareEntry[] =>
  Array.isArray(value) && value.every(isMetaShareEntry);

const parseMetaShare = (data: unknown, file: string): PipelineMetaShare => {
  if (!isRecord(data)) {
    throw new Error(`${file} has an unexpected shape`);
  }
  const { generatedAt, windowDays } = data;
  const decks = data.decks;
  if (
    !isString(generatedAt) ||
    !(windowDays === null || isFiniteNumber(windowDays)) ||
    !isMetaShareEntryArray(decks)
  ) {
    throw new Error(`${file} has an unexpected shape`);
  }
  return {
    generatedAt,
    windowDays,
    decks,
  };
};

// A failed load throws. React Query retries it and then reports an error,
// so a bad response is never cached as "no share data".
export const loadMetaShare = async (
  window: WindowId,
  tier: ArtefactTier
): Promise<PipelineMetaShare> =>
  parseMetaShare(
    await loadTieredArtefact("meta-share", window, tier),
    windowDataFile("meta-share", window)
  );

export interface SanitisedMatchupData {
  matchups: PipelineMatchupData;
  dropped: number;
}

export const sanitiseMatchupData = (
  data: JsonObject
): SanitisedMatchupData => {
  let dropped = 0;
  const matchups: PipelineMatchupData = {};
  for (const [deckName, rows] of Object.entries(data)) {
    if (!Array.isArray(rows)) {
      dropped += 1;
      continue;
    }
    const validRows: MatchupType[] = [];
    for (const row of rows) {
      if (
        isRecord(row) &&
        typeof row.name === "string" &&
        typeof row.winRate === "number" &&
        Number.isFinite(row.winRate) &&
        row.winRate >= 0 &&
        row.winRate <= 1 &&
        typeof row.totalGames === "number" &&
        Number.isFinite(row.totalGames) &&
        row.totalGames >= 0
      ) {
        validRows.push({ name: row.name, winRate: row.winRate, totalGames: row.totalGames });
      } else {
        dropped += 1;
      }
    }
    if (validRows.length === 0 && rows.length > 0) {
      dropped += 1;
      continue;
    }
    matchups[deckName] = validRows;
  }
  return { matchups, dropped };
};

export const fetchMatchupData = async (window: WindowId): Promise<PipelineMatchupData> => {
  const file = windowDataFile("matchup-data", window);
  const data = await loadWindowArtefact("matchup-data", window);
  if (!isRecord(data)) {
    throw new Error(`${file} has an unexpected shape`);
  }

  const { matchups, dropped } = sanitiseMatchupData(data);

  if (dropped > 0) {
    console.warn(`Dropped ${dropped} invalid matchup entries from ${file}`);
  }
  if (Object.keys(matchups).length === 0) {
    throw new Error(`${file} has no valid matchup entries`);
  }
  return matchups;
};
