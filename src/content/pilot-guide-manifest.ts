/**
 * Publication keys for the approved pilot guides, without their article
 * payloads. The deck-page section loads the full record (with the article
 * body) lazily from the content module; list pages only need this existence
 * decision, so the guide article stays out of their chunks entirely.
 */

export interface PublishedGuideKey {
  deckId: string;
  locale: string;
}

export const publishedGuideKeys: readonly PublishedGuideKey[] = [
  {
    deckId: "mega-charizard-y-ex-b1a-014&charizard-c1-018",
    locale: "en",
  },
];
