/**
 * Publication entries for the approved pilot guides, without their article
 * payloads. The deck-page section loads the full record (with the article
 * body) lazily from the content module; list pages only need this existence
 * decision, so the guide article stays out of their chunks entirely. Each
 * entry carries the record's approval identity so a badge can refuse an
 * unapproved record without the bytes, and the agreement test pins every
 * entry to a record that passes the publication contract.
 */

export interface PublishedGuideKey {
  deckId: string;
  locale: string;
}

export interface PublishedGuideEntry extends PublishedGuideKey {
  approved: boolean;
  reviewer: string;
  reviewedAt: string;
  window: string;
  dataVersion: string;
}

export const publishedGuideEntries: readonly PublishedGuideEntry[] = [
  {
    deckId: "mega-charizard-y-ex-b1a-014&charizard-c1-018",
    locale: "en",
    approved: true,
    reviewer: "drearyDusk",
    reviewedAt: "2026-12-01",
    window: "20d",
    dataVersion: "bed50f687105a416",
  },
];

export const publishedGuideKeys: readonly PublishedGuideKey[] = publishedGuideEntries.map(
  ({ deckId, locale }) => ({ deckId, locale })
);
