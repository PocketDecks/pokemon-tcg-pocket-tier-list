/**
 * Validation for pilot deck-guide content records.
 *
 * A record is shown only when it is approved by a named reviewer. Drafts stay
 * unpublished. Substitution rules follow the official deck-building guide:
 * a 20-card deck with at most two copies of any card name.
 */

export interface CitedStatement {
  text: string;
  source: string;
}

export interface Substitution {
  addCardId: string;
  addCount: number;
  removeCardId: string;
  removeCount: number;
  resultingTotal: number;
  maxCopies: number;
  source: string;
}

export interface PilotGuideRecord {
  deckId: string;
  locale: "en" | "ja";
  approved: boolean;
  reviewer: string;
  gamePlan: CitedStatement[];
  substitutions: Substitution[];
}

const MAX_COPIES = 2;
const DECK_SIZE = 20;

const isCited = (statement: CitedStatement): boolean =>
  statement.text.trim().length > 0 && statement.source.trim().length > 0;

export const validSubstitution = (entry: Substitution): boolean =>
  entry.addCount > 0 &&
  entry.removeCount > 0 &&
  entry.resultingTotal === DECK_SIZE &&
  entry.maxCopies <= MAX_COPIES &&
  entry.source.trim().length > 0;

export const validGuideRecord = (record: PilotGuideRecord): boolean =>
  record.deckId.trim().length > 0 &&
  (record.locale === "en" || record.locale === "ja") &&
  (!record.approved || record.reviewer.trim().length > 0) &&
  record.gamePlan.every(isCited) &&
  record.substitutions.every(validSubstitution);

/** Rendering gate: an unapproved record never reaches users. */
export const isPublished = (record: PilotGuideRecord): boolean =>
  record.approved && validGuideRecord(record);
