/**
 * Validation for pilot deck-guide content records.
 *
 * Legality is derived from the real captured source list and the proposed
 * replacement, never from caller-supplied summary numbers. A record is shown
 * only when approved by a named reviewer with a review date. Drafts stay
 * unpublished. Card-name resolution uses the installed catalogue.
 */

import { CARDS_BY_ID } from "./cards-api";

export interface CitedStatement {
  text: string;
  source: string;
}

export interface DeckCardEntry {
  id: string;
  count: number;
}

export interface Substitution {
  /** The actual captured list this substitution starts from. */
  sourceCards: DeckCardEntry[];
  addCardId: string;
  addCount: number;
  removeCardId: string;
  removeCount: number;
  source: string;
}

export interface PilotGuideSegment {
  readonly text: string;
  readonly href?: string;
  readonly external?: boolean;
}

export type PilotGuideBlock =
  | { readonly kind: "h2"; readonly text: string; readonly segments?: readonly PilotGuideSegment[] }
  | { readonly kind: "h3"; readonly text: string; readonly segments?: readonly PilotGuideSegment[] }
  | { readonly kind: "p"; readonly segments: readonly PilotGuideSegment[] }
  | { readonly kind: "scenario"; readonly segments: readonly PilotGuideSegment[] }
  | { readonly kind: "ul"; readonly items: readonly (readonly PilotGuideSegment[])[] }
  | {
      readonly kind: "table";
      readonly head: readonly (readonly PilotGuideSegment[])[];
      readonly rows: readonly (readonly (readonly PilotGuideSegment[])[])[];
    };

export interface PilotGuideArticle {
  readonly title: string;
  /** Link-annotated title for the visible heading; `title` stays the plain
   * string that SEO metadata renders. Optional so older records stay valid. */
  readonly titleSegments?: readonly PilotGuideSegment[];
  /** What backs the article's claims; an article without citations never publishes. */
  readonly citations?: readonly string[];
  readonly blocks: readonly PilotGuideBlock[];
}

export interface PilotGuideRecord {
  deckId: string;
  locale: "en" | "ja";
  approved: boolean;
  reviewer: string;
  reviewedAt: string;
  window: string;
  dataVersion: string;
  gamePlan: CitedStatement[];
  substitutions: Substitution[];
  matchupNotes: CitedStatement[];
  article?: PilotGuideArticle;
}

const MAX_COPIES = 2;
const DECK_SIZE = 20;

const isPositiveInteger = (value: number): boolean => Number.isInteger(value) && value > 0;

const resolveName = (id: string): string | undefined => CARDS_BY_ID.get(id)?.name;

const isBasicPokemon = (id: string): boolean => {
  const card = CARDS_BY_ID.get(id);
  return card !== undefined && card.supertype === "Pokémon" && card.stage === "Basic";
};

const isCited = (statement: CitedStatement): boolean =>
  typeof statement.text === "string" &&
  statement.text.trim().length > 0 &&
  typeof statement.source === "string" &&
  statement.source.trim().length > 0;

/** Apply a substitution to the real list and return the resulting list, or null if invalid. */
export const applySubstitution = (entry: Substitution): DeckCardEntry[] | null => {
  if (!resolveName(entry.addCardId) || !resolveName(entry.removeCardId)) return null;
  if (!isPositiveInteger(entry.addCount) || !isPositiveInteger(entry.removeCount)) return null;
  if (!Array.isArray(entry.sourceCards) || entry.sourceCards.length === 0) return null;
  if (entry.sourceCards.some((card) => !resolveName(card.id) || !isPositiveInteger(card.count))) return null;

  const counts = new Map<string, number>();
  for (const card of entry.sourceCards) counts.set(card.id, (counts.get(card.id) ?? 0) + card.count);

  const available = counts.get(entry.removeCardId) ?? 0;
  if (available < entry.removeCount) return null;
  const nextRemove = available - entry.removeCount;
  if (nextRemove === 0) counts.delete(entry.removeCardId);
  else counts.set(entry.removeCardId, nextRemove);
  counts.set(entry.addCardId, (counts.get(entry.addCardId) ?? 0) + entry.addCount);

  const result = [...counts].map(([id, count]) => ({ id, count }));
  if (result.reduce((sum, card) => sum + card.count, 0) !== DECK_SIZE) return null;

  const byName = new Map<string, number>();
  for (const card of result) {
    const name = resolveName(card.id);
    if (!name) return null;
    byName.set(name, (byName.get(name) ?? 0) + card.count);
  }
  if ([...byName.values()].some((count) => count > MAX_COPIES)) return null;
  if (!result.some((card) => isBasicPokemon(card.id))) return null;
  return result;
};

export const validSubstitution = (entry: Substitution): boolean =>
  applySubstitution(entry) !== null &&
  typeof entry.source === "string" &&
  entry.source.trim().length > 0;

// Article-body safety: internal links must be deck or expansion-list routes on
// this site, external links must be https, and every segment must carry
// visible text.
const ROUTE_HREF_PATTERN = /^\/(deck\/[a-z0-9&-]+|expansion-list\/[a-z0-9-]+)\/$/;

const validSegment = (segment: PilotGuideSegment): boolean =>
  typeof segment.text === "string" &&
  segment.text.trim().length > 0 &&
  (segment.href === undefined ||
    (segment.external === true
      ? segment.href.startsWith("https://")
      : ROUTE_HREF_PATTERN.test(segment.href)));

const validSegments = (segments: readonly PilotGuideSegment[]): boolean =>
  segments.length > 0 && segments.every(validSegment);

const validArticleBlock = (block: PilotGuideBlock): boolean => {
  switch (block.kind) {
    case "h2":
    case "h3":
      return (
        typeof block.text === "string" &&
        block.text.trim().length > 0 &&
        (block.segments === undefined || validSegments(block.segments))
      );
    case "p":
    case "scenario":
      return validSegments(block.segments);
    case "ul":
      return block.items.length > 0 && block.items.every(validSegments);
    case "table":
      return (
        block.head.length > 0 &&
        block.head.every(validSegments) &&
        block.rows.length > 0 &&
        block.rows.every((row) => row.length > 0 && row.every(validSegments))
      );
    default:
      return false;
  }
};

const validArticle = (article: PilotGuideArticle): boolean =>
  typeof article.title === "string" &&
  article.title.trim().length > 0 &&
  Array.isArray(article.citations) &&
  article.citations.length > 0 &&
  article.citations.every((citation) => typeof citation === "string" && citation.trim().length > 0) &&
  article.blocks.length > 0 &&
  article.blocks.every(validArticleBlock) &&
  // an empty segment array would render a blank heading, so it never publishes
  (article.titleSegments === undefined || validSegments(article.titleSegments));

const hasMeaningfulContent = (record: PilotGuideRecord): boolean =>
  record.article !== undefined
    ? validArticle(record.article)
    : record.gamePlan.length > 0 &&
      record.gamePlan.every(isCited) &&
      record.substitutions.length > 0 &&
      record.substitutions.every(validSubstitution) &&
      record.matchupNotes.length > 0 &&
      record.matchupNotes.every(isCited);

export const validGuideRecord = (record: PilotGuideRecord): boolean =>
  typeof record.deckId === "string" &&
  record.deckId.trim().length > 0 &&
  (record.locale === "en" || record.locale === "ja") &&
  hasMeaningfulContent(record) &&
  (!record.approved ||
    (record.reviewer.trim().length > 0 &&
      record.reviewedAt.trim().length > 0 &&
      record.window.trim().length > 0 &&
      record.dataVersion.trim().length > 0));

/** Rendering gate: an unapproved or invalid record never reaches users. */
export const isPublished = (record: PilotGuideRecord): boolean =>
  record.approved === true && validGuideRecord(record);
