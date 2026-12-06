/**
 * Store for approved pilot guide records.
 *
 * Real drafts are never registered here. Only records that have passed the
 * contract (including the approval gate) are supplied by the owner-controlled
 * content pipeline. Tests inject synthetic approved fixtures through the
 * provider; production has no records until the owner signs off real content.
 *
 * The publication decision is split from the payloads: list pages ask whether
 * a guide exists for a deck and locale (this module plus the manifest, no
 * article bytes), while the deck-page section loads the full record — article
 * included — lazily from the content module on the deck route only.
 */

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { isPublished, type PilotGuideRecord } from "./pilot-guide-contract";
import { publishedGuideEntries } from "../content/pilot-guide-manifest";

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

const PUBLISHED_ENTRIES = new Map(
  publishedGuideEntries.map((entry) => [keyFor(entry.deckId, entry.locale), entry])
);

/** Returns a record only when it exists for the deck and locale and is
 * published. Registry records (owner pipeline, tests) are the synchronous
 * path; the production-published payloads load lazily on the deck route, so
 * this lookup never drags the article into a list page's chunk. */
export const publishedGuideFor = (
  registry: PilotGuideRegistry,
  deckId: string,
  locale: string
): PilotGuideRecord | null => {
  const record = registry[keyFor(deckId, locale)];
  if (!record || record.deckId !== deckId || record.locale !== locale) return null;
  return isPublished(record) ? record : null;
};

/** The existence decision shared by the deck page and list badges, matching
 * the detail page's publication rule: a registry record must itself be
 * published, and a manifest entry must be approved. A listed key paired with
 * an unapproved, invalid, wrong-deck or wrong-locale record never shows. */
export const hasPublishedGuide = (
  registry: PilotGuideRegistry,
  deckId: string,
  locale: string
): boolean => {
  const key = keyFor(deckId, locale);
  if (registry[key]) return publishedGuideFor(registry, deckId, locale) !== null;
  return PUBLISHED_ENTRIES.get(key)?.approved === true;
};

export const usePublishedGuide = (deckId: string, locale: string): PilotGuideRecord | null =>
  publishedGuideFor(useContext(PilotGuideContext), deckId, locale);

/** The existence decision a list page applies once per rendered deck. */
export const usePublishedGuideLookup = (locale: string): ((deckId: string) => boolean) => {
  const registry = useContext(PilotGuideContext);
  return (deckId: string) => hasPublishedGuide(registry, deckId, locale);
};

/** Loads the production-published record for the deck and locale lazily, so
 * the guide article is fetched on the deck route only; a registry record (the
 * owner pipeline or a test fixture) takes precedence and skips the load. A
 * production record must still carry this exact deck and locale and pass the
 * publication contract — a listed key paired with an unapproved, invalid,
 * wrong-deck or wrong-locale record never publishes. */
export const usePublishedGuideRecord = (deckId: string, locale: string): PilotGuideRecord | null => {
  const registry = useContext(PilotGuideContext);
  const stored = publishedGuideFor(registry, deckId, locale);
  const [loaded, setLoaded] = useState<PilotGuideRecord | null>(null);
  useEffect(() => {
    if (stored) return;
    let alive = true;
    import("../content/pilot-guides").then((module) => {
      if (!alive) return;
      const record = module.publishedPilotGuides[keyFor(deckId, locale)] ?? null;
      setLoaded(record && record.deckId === deckId && record.locale === locale && isPublished(record) ? record : null);
    });
    return () => {
      alive = false;
    };
  }, [stored, deckId, locale]);
  return stored ?? loaded;
};
