import { deckArchetypeSlug } from "../../app/deck-archetype";
import type { FullDeckType, MatchupType } from "../../app/deck-types";
import type { HubVariantRecord } from "../../app/use-hub-file";

export interface CoreCard {
  count: number;
  id: string;
}

export interface SimilarDeck {
  deck: FullDeckType;
  shared: number;
}

const CARD_ENTRY = /^([1-9]\d*):([a-z0-9-]+)$/;

const byText = (a: string, b: string) => a.localeCompare(b);

export const parseCardEntry = (entry: string): CoreCard | null => {
  const match = CARD_ENTRY.exec(entry);
  return match ? { count: Number(match[1]), id: match[2] } : null;
};

export const isFoldedCard = (percent: number): boolean =>
  Number(percent.toFixed(1)) < 10;

export const coreCardsOf = (entries: string[]): CoreCard[] =>
  entries.flatMap((entry) => {
    const card = parseCardEntry(entry);
    return card ? [card] : [];
  });

export const sharedCoreCards = (lists: string[][]): CoreCard[] => {
  const parsed = lists.map((entries) => {
    const byId = new Map<string, number>();
    for (const card of coreCardsOf(entries)) {
      byId.set(card.id, (byId.get(card.id) ?? 0) + card.count);
    }
    return byId;
  });
  if (parsed.length === 0) return [];
  const [first, ...rest] = parsed;
  const shared: CoreCard[] = [];
  for (const [id, count] of first) {
    const minimum = rest.reduce(
      (min, list) => Math.min(min, list.get(id) ?? 0),
      count
    );
    if (minimum > 0) shared.push({ id, count: minimum });
  }
  return shared.sort((a, b) => b.count - a.count || byText(a.id, b.id));
};

export type CardGroup = "Pokemon" | "Supporter" | "Item" | "Tool" | "Stadium" | "Other";

export interface AggregatedCard {
  id: string;
  count: number;
  copies: Record<number, number>;
  group: CardGroup;
  inclusions: number;
  percent: number;
}

export const cardGroupOf = (supertype: string, subtype: string): CardGroup => {
  if (supertype !== "Trainer") return "Pokemon";
  if (subtype === "Supporter" || subtype === "Item" || subtype === "Tool" || subtype === "Stadium") {
    return subtype;
  }
  return "Other";
};

export const resolvableListCount = (
  lists: string[][],
  resolve: (id: string) => { supertype: string; subtype: string } | undefined
): number =>
  lists.filter((entries) => coreCardsOf(entries).every((card) => resolve(card.id) !== undefined)).length;

export const aggregateCards = (
  lists: string[][],
  resolve: (id: string) => { supertype: string; subtype: string } | undefined
): AggregatedCard[] => {
  const resolvableLists = lists.filter((entries) =>
    coreCardsOf(entries).every((card) => resolve(card.id) !== undefined)
  );
  const total = resolvableLists.length;
  if (total === 0) return [];
  const byId = new Map<string, { inclusions: number; copies: Map<number, number> }>();
  for (const entries of resolvableLists) {
    const perList = new Map<string, number>();
    for (const card of coreCardsOf(entries)) {
      perList.set(card.id, (perList.get(card.id) ?? 0) + card.count);
    }
    for (const [id, count] of perList) {
      const row = byId.get(id) ?? { inclusions: 0, copies: new Map<number, number>() };
      row.inclusions += 1;
      row.copies.set(count, (row.copies.get(count) ?? 0) + 1);
      byId.set(id, row);
    }
  }
  const rows: AggregatedCard[] = [];
  for (const [id, row] of byId) {
    const card = resolve(id);
    if (!card) continue;
    const copies: Record<number, number> = {};
    for (const [count, listsWithCount] of [...row.copies.entries()].sort((a, b) => a[0] - b[0])) {
      copies[count] = listsWithCount;
    }
    rows.push({
      id,
      count: row.inclusions,
      copies,
      group: cardGroupOf(card.supertype, card.subtype),
      inclusions: row.inclusions,
      percent: (row.inclusions / total) * 100,
    });
  }
  return rows.sort(
    (a, b) => b.inclusions - a.inclusions || byText(a.id, b.id)
  );
};

export const mostIncluded = <T extends { count: number }>(cards: T[], limit: number): T[] =>
  [...cards].sort((a, b) => b.count - a.count).slice(0, limit);

export const pickMatchups = (
  matchups: MatchupType[] | undefined,
  self: string,
  opponents: Set<string>,
  minGames: number,
  limit: number
): { best: MatchupType[]; worst: MatchupType[] } => {
  const eligible = (matchups ?? []).filter(
    (matchup) => matchup.name !== self && opponents.has(matchup.name) && matchup.totalGames > minGames
  );
  const best = [...eligible]
    .sort((a, b) => b.winRate - a.winRate || byText(a.name, b.name))
    .slice(0, limit);
  const bestNames = new Set(best.map((matchup) => matchup.name));
  const worst = eligible
    .filter((matchup) => !bestNames.has(matchup.name))
    .sort((a, b) => a.winRate - b.winRate || byText(a.name, b.name))
    .slice(0, limit);
  return { best, worst };
};

export const similarDecks = (
  decks: FullDeckType[],
  core: Set<string>,
  hub: string,
  limit: number
): SimilarDeck[] =>
  decks
    .filter((deck) => deckArchetypeSlug(deck.name) !== hub)
    .map((deck) => ({
      deck,
      shared: new Set(deck.bestList.cards.map((card) => card.id).filter((id) => core.has(id))).size,
    }))
    .filter((entry) => entry.shared > 0)
    .sort((a, b) => b.shared - a.shared || byText(a.deck.name, b.deck.name))
    .slice(0, limit);

export const newestFirst = <T extends HubVariantRecord>(variants: T[]): T[] =>
  [...variants].sort((a, b) => b.lastSeen.localeCompare(a.lastSeen) || byText(a.variant, b.variant));

export interface ArchiveEra {
  id: string;
  name: string;
  start: string;
  end: string | null;
}

export const archiveEraForRecord = (
  record: Pick<HubVariantRecord, "firstSeen" | "lastSeen">,
  eras: readonly ArchiveEra[]
): string | null => {
  for (const era of eras) {
    if (record.firstSeen < era.start) continue;
    if (era.end !== null && record.firstSeen >= era.end) continue;
    return era.id;
  }
  return null;
};

export const archiveErasForRecord = (
  record: Pick<HubVariantRecord, "eras" | "firstSeen" | "lastSeen">,
  eras: readonly ArchiveEra[]
): string[] => {
  if (record.eras !== undefined && record.eras.length > 0) {
    const known = new Set(eras.map((era) => era.id));
    return [...new Set(record.eras.map((sighting) => sighting.era).filter((id) => known.has(id)))];
  }
  const fallback = archiveEraForRecord(record, eras);
  return fallback === null ? [] : [fallback];
};

export const visibleArchiveRecords = (
  records: HubVariantRecord[],
  era: string,
  eras: readonly ArchiveEra[]
): HubVariantRecord[] =>
  records.filter((record) => archiveErasForRecord(record, eras).includes(era));

export interface ArchetypeTotals {
  winRate: number | null;
  totalGames: number;
  shareOfField: number | null;
  shareGames: number;
  fieldGames: number | null;
  variants: number;
  shareVariants: number;
}

export const archetypeTotals = (
  variants: {
    winRate: number | null;
    totalGames: number | null;
    share: number | null;
    windowGames: number | null;
  }[],
  fieldGames: number | null
): ArchetypeTotals | null => {
  let wins = 0;
  let total = 0;
  let shareGames = 0;
  let counted = 0;
  let shareCounted = 0;
  let shareKnown = false;
  for (const variant of variants) {
    if (variant.winRate !== null && variant.totalGames !== null && variant.totalGames > 0) {
      wins += variant.winRate * variant.totalGames;
      total += variant.totalGames;
      counted += 1;
    }
    if (variant.share !== null && variant.windowGames !== null) {
      shareGames += variant.windowGames;
      shareCounted += 1;
      shareKnown = true;
    }
  }
  if (counted === 0 && !shareKnown) return null;
  return {
    winRate: total > 0 ? wins / total : null,
    totalGames: total,
    shareOfField:
      shareKnown && fieldGames !== null && fieldGames > 0
        ? shareGames / fieldGames
        : null,
    shareGames,
    fieldGames,
    variants: counted,
    shareVariants: shareCounted,
  };
};

export const hubPeak = (variants: HubVariantRecord[]): { share: number; date: string } | null =>
  variants.reduce<{ share: number; date: string } | null>((peak, variant) => {
    if (variant.peakShare === null || variant.peakDate === null) return peak;
    return peak === null || variant.peakShare > peak.share
      ? { share: variant.peakShare, date: variant.peakDate }
      : peak;
  }, null);
