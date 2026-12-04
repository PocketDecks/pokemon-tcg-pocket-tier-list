/**
 * Store for approved pilot guide records.
 *
 * Real drafts are never registered here. Only records that have passed the
 * contract (including the approval gate) are supplied by the owner-controlled
 * content pipeline. Tests inject synthetic approved fixtures through the
 * provider; production has no records until the owner signs off real content.
 */

import { createContext, useContext, type ReactNode } from "react";
import { isPublished, type PilotGuideRecord } from "./pilot-guide-contract";
import { publishedPilotGuides } from "../content/pilot-guides";

export type PilotGuideRegistry = Record<string, PilotGuideRecord>;

const EMPTY: PilotGuideRegistry = {};
const PilotGuideContext = createContext<PilotGuideRegistry>(EMPTY);

export const PilotGuideProvider = ({
  records,
  children,
}: {
  records: PilotGuideRegistry;
  children: ReactNode;
}) => <PilotGuideContext.Provider value={records}>{children}</PilotGuideContext.Provider>;

const keyFor = (deckId: string, locale: string) => `${deckId}::${locale}`;

/** Returns a record only when it exists for the deck and locale and is published.
 * Production-published records from the content module are always in the pool;
 * provider records (owner pipeline, tests) take precedence on key collisions. */
export const publishedGuideFor = (
  registry: PilotGuideRegistry,
  deckId: string,
  locale: string
): PilotGuideRecord | null => {
  const merged = { ...publishedPilotGuides, ...registry };
  const record = merged[keyFor(deckId, locale)];
  if (!record || record.deckId !== deckId || record.locale !== locale) return null;
  return isPublished(record) ? record : null;
};

export const usePublishedGuide = (deckId: string, locale: string): PilotGuideRecord | null =>
  publishedGuideFor(useContext(PilotGuideContext), deckId, locale);

/** Returns the same deck-ID and locale eligibility check PilotGuideSection
 * applies, as a plain lookup a list page can call once per rendered deck. */
export const usePublishedGuideLookup = (
  locale: string
): ((deckId: string) => PilotGuideRecord | null) => {
  const registry = useContext(PilotGuideContext);
  return (deckId: string) => publishedGuideFor(registry, deckId, locale);
};
