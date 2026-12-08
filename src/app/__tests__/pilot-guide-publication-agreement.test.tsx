/**
 * The manifest badge and the detail page must agree on what publishes. Every
 * manifest entry is pinned to a production record that passes the
 * publication contract (identity, approval and validity), and the badge
 * refuses an unapproved, invalid, wrong-deck or wrong-locale registry record
 * even when a manifest key is listed for it.
 */

import { describe, expect, it } from "vitest";
import { hasPublishedGuide, publishedGuideFor } from "../pilot-guide-store";
import { isPublished } from "../pilot-guide-contract";
import { publishedGuideEntries } from "../../content/pilot-guide-manifest";
import { publishedPilotGuides } from "../../content/pilot-guides";
import type { PilotGuideRecord } from "../pilot-guide-contract";

const CHARIZARD_KEY = "mega-charizard-y-ex-b1a-014&charizard-c1-018::en";
const production = publishedPilotGuides[CHARIZARD_KEY];

describe("the manifest badge agrees with the detail page's publication rule", () => {
  it("pins every manifest entry to a record the contract publishes", () => {
    for (const entry of publishedGuideEntries) {
      const record = publishedPilotGuides[`${entry.deckId}::${entry.locale}`];
      expect(record, `manifest entry ${entry.deckId}::${entry.locale} needs a record`).toBeTruthy();
      expect(record.deckId).toBe(entry.deckId);
      expect(record.locale).toBe(entry.locale);
      expect(record.approved).toBe(entry.approved);
      expect(record.reviewer).toBe(entry.reviewer);
      expect(record.reviewedAt).toBe(entry.reviewedAt);
      expect(record.window).toBe(entry.window);
      expect(record.dataVersion).toBe(entry.dataVersion);
      expect(isPublished(record)).toBe(true);
    }
  });

  it("lists every contract-published production record so no live guide is unbadged", () => {
    for (const [key, record] of Object.entries(publishedPilotGuides)) {
      if (isPublished(record)) {
        expect(
          publishedGuideEntries.some((entry) => `${entry.deckId}::${entry.locale}` === key),
          `published record ${key} needs a manifest entry`
        ).toBe(true);
      }
    }
  });

  it("refuses an unapproved registry record under a listed key", () => {
    const unapproved: PilotGuideRecord = { ...production, approved: false };
    const registry = { [CHARIZARD_KEY]: unapproved };
    expect(publishedGuideFor(registry, production.deckId, production.locale)).toBeNull();
    expect(hasPublishedGuide(registry, production.deckId, production.locale)).toBe(false);
  });

  it("refuses an invalid registry record under a listed key", () => {
    const invalid: PilotGuideRecord = { ...production, dataVersion: "" };
    const registry = { [CHARIZARD_KEY]: invalid };
    expect(publishedGuideFor(registry, production.deckId, production.locale)).toBeNull();
    expect(hasPublishedGuide(registry, production.deckId, production.locale)).toBe(false);
  });

  it("refuses a wrong-deck or wrong-locale record under a listed key", () => {
    const wrongDeck: PilotGuideRecord = { ...production, deckId: "lucario-b2a-007&rampardos-a1-091" };
    const wrongLocale: PilotGuideRecord = { ...production, locale: "ja" };
    expect(hasPublishedGuide({ [CHARIZARD_KEY]: wrongDeck }, production.deckId, production.locale)).toBe(false);
    expect(hasPublishedGuide({ [CHARIZARD_KEY]: wrongLocale }, production.deckId, production.locale)).toBe(false);
  });

  it("still shows the normal approved record and a cold unrelated deck keeps the payload out", () => {
    expect(publishedGuideFor({ [CHARIZARD_KEY]: production }, production.deckId, production.locale)).toBe(production);
    expect(hasPublishedGuide({ [CHARIZARD_KEY]: production }, production.deckId, production.locale)).toBe(true);
    // with no registry record the manifest entry carries the badge without
    // the payload, and the cold unrelated deck has no entry at all
    expect(hasPublishedGuide({}, production.deckId, production.locale)).toBe(true);
    expect(hasPublishedGuide({}, "hoopa-ex-b4-103&mega-absol-ex-b1-151", "en")).toBe(false);
  });
});
