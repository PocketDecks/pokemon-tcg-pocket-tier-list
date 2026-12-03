import { describe, expect, it } from "vitest";
import { cardIdFromHref, cardImageFromHref } from "../card-preview";
import { CARDS_BY_ID } from "../cards-api";
import { cardHubFor } from "../card-hub";
import { publishedPilotGuides } from "../../content/pilot-guides";
import type { PilotGuideRecord } from "../pilot-guide-contract";

const cardHrefs = (record: PilotGuideRecord): string[] => {
  const hrefs: string[] = [];
  const walk = (segments: readonly { text: string; href?: string; external?: boolean }[]) => {
    for (const segment of segments) {
      if (segment.external && segment.href?.startsWith("https://pocket.limitlesstcg.com/cards/")) {
        hrefs.push(segment.href);
      }
    }
  };
  for (const block of record.article?.blocks ?? []) {
    if (block.kind === "p" || block.kind === "scenario") walk(block.segments);
    if (block.kind === "ul") for (const item of block.items) walk(item);
    if (block.kind === "table") {
      for (const cell of block.head) walk(cell);
      for (const row of block.rows) for (const cell of row) walk(cell);
    }
  }
  return hrefs;
};

const publishedArticles = Object.values(publishedPilotGuides).filter(
  (record) => record.article !== undefined
);

describe("guide card href resolution", () => {
  it("decodes a Limitless card href into the catalogue id", () => {
    expect(cardIdFromHref("https://pocket.limitlesstcg.com/cards/B2b/7")).toBe("b2b-007");
    expect(cardIdFromHref("https://pocket.limitlesstcg.com/cards/A4a/10")).toBe("a4a-010");
    // promo sets carry the hyphen the ids drop
    expect(cardIdFromHref("https://pocket.limitlesstcg.com/cards/P-A/7")).toBe("pa-007");
  });

  it("rejects hrefs that are not https Limitless card references", () => {
    expect(cardIdFromHref("/deck/mega-charizard-y-ex-b1a-014&charizard-c1-018/")).toBeNull();
    expect(cardIdFromHref("http://pocket.limitlesstcg.com/cards/B1a/14")).toBeNull();
    expect(cardIdFromHref("https://pocket.limitlesstcg.com/decks")).toBeNull();
    expect(cardIdFromHref("https://pocket.limitlesstcg.com/cards/B1a/")).toBeNull();
    expect(cardIdFromHref("https://pocket.limitlesstcg.com/cards/B1a/14/x")).toBeNull();
  });

  it("returns no image for a set the catalogue does not carry", () => {
    expect(cardIdFromHref("https://pocket.limitlesstcg.com/cards/Z9/1")).toBe("z9-001");
    expect(cardImageFromHref("https://pocket.limitlesstcg.com/cards/Z9/1")).toBeNull();
  });

  it("matches the catalogue name behind a card href", () => {
    expect(CARDS_BY_ID.get(cardIdFromHref("https://pocket.limitlesstcg.com/cards/B2b/7")!)?.name).toBe(
      "Charmander"
    );
    expect(CARDS_BY_ID.get(cardIdFromHref("https://pocket.limitlesstcg.com/cards/P-A/7")!)?.name).toBe(
      "Professor's Research"
    );
  });
});

describe("published guide card references resolve to exact card images", () => {
  it("covers every published article", () => {
    expect(publishedArticles.map((record) => record.deckId)).toEqual([
      "mega-charizard-y-ex-b1a-014&charizard-c1-018",
    ]);
  });

  it("resolves all 12 card references of the published article", () => {
    const hrefs = publishedArticles.flatMap((record) => cardHrefs(record));
    expect(hrefs).toHaveLength(12);
    for (const href of hrefs) {
      const image = cardImageFromHref(href);
      expect(image, href).toMatch(/^https:\/\/raw\.githubusercontent\.com\/.+\.webp$/);
      expect(CARDS_BY_ID.get(cardIdFromHref(href)!)?.image, href).toBe(image);
    }
  });

  it("leaves a non-card external href without a preview", () => {
    expect(cardImageFromHref("https://pocket.limitlesstcg.com/decks")).toBeNull();
  });

  it("gives the b2b expansion page an eye for Charmeleon with the exact print", () => {
    const charmeleon = CARDS_BY_ID.get("b2b-008")!;
    expect(cardHubFor(charmeleon)).toBe("charmeleon");
    expect(charmeleon.image).toMatch(/\/cards\/b2b\/008\.webp$/);
  });
});
