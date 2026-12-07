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

/** A registry record owns its key, so a rejected one publishes nothing. A
 * loaded record only applies to the key it was fetched for. */
export const usePublishedGuideRecord = (deckId: string, locale: string): PilotGuideRecord | null => {
  const registry = useContext(PilotGuideContext);
  const key = keyFor(deckId, locale);
  const claimed = registry[key] !== undefined;
  const stored = publishedGuideFor(registry, deckId, locale);
  // a key the manifest does not list publishes nothing: importing the article
  // module for it would fetch the guide chunk on every deck route
  const listed = PUBLISHED_ENTRIES.has(key);
  const [loaded, setLoaded] = useState<{ key: string; record: PilotGuideRecord | null } | null>(null);
  useEffect(() => {
    if (claimed || !listed) return;
    let alive = true;
    import("../content/pilot-guides").then((module) => {
      if (!alive) return;
      const record = module.publishedPilotGuides[key] ?? null;
      setLoaded({
        key,
        record: record && record.deckId === deckId && record.locale === locale && isPublished(record) ? record : null,
      });
    });
    return () => {
      alive = false;
    };
  }, [claimed, listed, key, deckId, locale]);
  if (claimed) return stored;
  return loaded && loaded.key === key ? loaded.record : null;
};
