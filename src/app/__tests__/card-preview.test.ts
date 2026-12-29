import { describe, expect, it } from "vitest";
import { cardIdFromHref, cardImageFromHref } from "../card-preview";
import { CARDS_BY_ID } from "../cards-api";
import { cardHubFor } from "../card-hub";
import { publishedPilotGuides } from "../../content/pilot-guides";
import inventory from "../../content/mega-charizard-y-guide-links.json";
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
    if (block.kind === "h2" || block.kind === "h3") walk(block.segments ?? []);
    if (block.kind === "ul") for (const item of block.items) walk(item);
    if (block.kind === "table") {
      for (const cell of block.head) walk(cell);
      for (const row of block.rows) for (const cell of row) walk(cell);
    }
  }
  const titleSegments = record.article?.titleSegments ?? [];
  walk(titleSegments);
  return hrefs;
};

const publishedArticles = Object.values(publishedPilotGuides).filter(
  (record) => record.article !== undefined
);

/** The canonical key behind an inventory location string. Blocks, list items
 * and table data rows are indexed from zero, a `table.rNcN` row index counts
 * rows under the head, and the legacy `(block N)` forms share the block
 * indexing while naming the block's kind. */
const locationKey = (record: PilotGuideRecord, location: string): string | null => {
  const blocks = record.article?.blocks ?? [];
  if (location === "title") return "title";
  const table = /^block\[(\d+)\]\.table\.r(\d+)c(\d+)$/.exec(location);
  if (table) {
    const block = blocks[Number(table[1])];
    return block?.kind === "table" && block.rows[Number(table[2])]?.[Number(table[3])]
      ? `block ${table[1]} table r${table[2]}c${table[3]}`
      : null;
  }
  const modernItem = /^block\[(\d+)\]\.ul\[(\d+)\]$/.exec(location);
  if (modernItem) {
    const block = blocks[Number(modernItem[1])];
    return block?.kind === "ul" && block.items[Number(modernItem[2])]
      ? `block ${modernItem[1]} ul ${modernItem[2]}`
      : null;
  }
  const legacyItem = /^ul item (\d+) \(block (\d+)\)$/.exec(location);
  if (legacyItem) {
    const block = blocks[Number(legacyItem[2])];
    return block?.kind === "ul" && block.items[Number(legacyItem[1])]
      ? `block ${legacyItem[2]} ul ${legacyItem[1]}`
      : null;
  }
  const text = /^block\[(\d+)\]\.(p|scenario|h\d)$/.exec(location) ?? /^(p|scenario|h\d) \(block (\d+)\)$/.exec(location);
  if (text) {
    const first = text[0].startsWith("block") ? text[1] : text[2];
    const kind = text[0].startsWith("block") ? text[2] : text[1];
    const block = blocks[Number(first)];
    return block?.kind === kind ? `block ${first} ${kind}` : null;
  }
  return null;
};

interface Occurrence {
  text: string;
  href: string;
  previous: string;
  next: string;
}

/** Every external card reference with the text that surrounds it, in reading
 * order, so a destination can be checked against the printing its own sentence
 * names rather than against a total. */
const occurrences = (record: PilotGuideRecord): Occurrence[] => {
  const found: Occurrence[] = [];
  const walk = (segments: readonly { text: string; href?: string; external?: boolean }[]) => {
    segments.forEach((segment, index) => {
      if (!segment.external || !segment.href?.startsWith("https://pocket.limitlesstcg.com/cards/")) {
        return;
      }
      found.push({
        text: segment.text,
        href: segment.href,
        previous: segments[index - 1]?.text ?? "",
        next: segments[index + 1]?.text ?? "",
      });
    });
  };
  for (const block of record.article?.blocks ?? []) {
    if (block.kind === "p" || block.kind === "scenario") walk(block.segments);
    if (block.kind === "h2" || block.kind === "h3") walk(block.segments ?? []);
    if (block.kind === "ul") for (const item of block.items) walk(item);
    if (block.kind === "table") {
      for (const cell of block.head) walk(cell);
      for (const row of block.rows) for (const cell of row) walk(cell);
    }
  }
  walk(record.article?.titleSegments ?? []);
  return found;
};

const articleText = (record: PilotGuideRecord): string =>
  (record.article?.blocks ?? [])
    .flatMap((block) => {
      if (block.kind === "p" || block.kind === "scenario") return block.segments.map((s) => s.text);
      if (block.kind === "h2" || block.kind === "h3") return [block.text];
      if (block.kind === "ul") return block.items.flatMap((item) => item.map((s) => s.text));
      if (block.kind === "table") {
        return [...block.head, ...block.rows.flat()].flatMap((cell) => cell.map((s) => s.text));
      }
      return [];
    })
    .join("");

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
    const b2bId = cardIdFromHref("https://pocket.limitlesstcg.com/cards/B2b/7");
    if (!b2bId) throw new Error("unresolved B2b href");
    expect(CARDS_BY_ID.get(b2bId)?.name).toBe(
      "Charmander"
    );
    const promoId = cardIdFromHref("https://pocket.limitlesstcg.com/cards/P-A/7");
    if (!promoId) throw new Error("unresolved promo href");
    expect(CARDS_BY_ID.get(promoId)?.name).toBe(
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

  it("resolves every audited card occurrence, including the exact printings the inventory names", () => {
    const hrefs = publishedArticles.flatMap((record) => cardHrefs(record));
    const auditedCardOccurrences = inventory.resolutions.filter(
      (entry) => entry.external
    );
    // the original twelve list references plus every prose, heading and
    // scenario occurrence the inventory audited
    expect(hrefs.length).toBe(auditedCardOccurrences.length);
    for (const href of hrefs) {
      const image = cardImageFromHref(href);
      expect(image, href).toMatch(/^https:\/\/raw\.githubusercontent\.com\/.+\.webp$/);
      const cardId = cardIdFromHref(href);
      if (!cardId) throw new Error(`unresolved href ${href}`);
      expect(CARDS_BY_ID.get(cardId)?.image, href).toBe(image);
    }
    // the separate Charizard printings never collapse into one destination
    expect(hrefs).toContain("https://pocket.limitlesstcg.com/cards/C1/18");
    expect(hrefs).toContain("https://pocket.limitlesstcg.com/cards/B1a/14");
    expect(hrefs).toContain("https://pocket.limitlesstcg.com/cards/B1a/13");
  });

  it("pairs each printing named after an occurrence with that occurrence's own destination", () => {
    const named = publishedArticles.flatMap(occurrences).flatMap((occurrence) => {
      const match = /^ \(([a-z0-9]{1,4}-\d{3})\)/.exec(occurrence.next);
      return match === null ? [] : [{ ...occurrence, printing: match[1] }];
    });
    // the rule must bite on a real share of the article, not one lucky segment
    expect(named.length).toBeGreaterThanOrEqual(13);
    for (const occurrence of named) {
      expect(cardIdFromHref(occurrence.href), `${occurrence.text} names ${occurrence.printing}`).toBe(
        occurrence.printing
      );
    }
  });

  it("keeps the excluded Mega Greninja phrase free of a card preview", () => {
    const inside = publishedArticles
      .flatMap(occurrences)
      .filter((occurrence) => `${occurrence.previous}${occurrence.text}`.includes("Mega Greninja"));
    // the phrase names a card the catalogue does not carry, so no printing of
    // the ordinary Greninja may be attached to it
    expect(inside).toEqual([]);
    const text = publishedArticles.map(articleText).join("");
    expect(text).toContain("with Mega Greninja");
    // the legitimate ordinary Greninja references keep their exact card
    expect(publishedArticles.flatMap(cardHrefs)).toContain("https://pocket.limitlesstcg.com/cards/A1/89");
  });

  it("derives every inventory destination from its own href", () => {
    // resolvesTo is what the inventory claims the link points at. The href is
    // the authority, so the assertion derives the id the same way the app does
    // and compares: a placeholder or a wrong id cannot pass, and the rows that
    // share one href must agree on it.
    for (const entry of inventory.resolutions) {
      const cardId = cardIdFromHref(entry.href);
      if (cardId) {
        expect(entry.resolvesTo, `${entry.location} ${entry.href}`).toBe(cardId);
        continue;
      }
      const expansion = /^\/expansion-list\/([a-z0-9]+)\/$/.exec(entry.href);
      expect(expansion, `${entry.location} ${entry.href} is neither a card nor an expansion href`).toBeTruthy();
      if (!expansion) throw new Error(`unmatched expansion href ${entry.href}`);
      expect(entry.resolvesTo, `${entry.location} ${entry.href}`).toBe(`expansion ${expansion[1]}`);
    }
  });

  it("binds each inventory occurrence to its own location, text and destination", () => {
    const deckIdentityHref = "/deck/mega-charizard-y-ex-b1a-014&charizard-c1-018/";
    const auditedHrefs = new Set(inventory.resolutions.map((entry) => entry.href));
    for (const record of publishedArticles) {
      const found = new Map<string, { text: string; href: string }[]>();
      const collect = (
        key: string,
        segments: readonly { text: string; href?: string; external?: boolean }[] | undefined
      ) => {
        for (const segment of segments ?? []) {
          if (!segment.href) continue;
          // the inventory owns the card references and the expansion links
          if (
            !auditedHrefs.has(segment.href) &&
            !segment.href.startsWith("https://pocket.limitlesstcg.com/cards/")
          ) {
            expect(segment.href, `unaudited link at ${key}`).toBe(deckIdentityHref);
            continue;
          }
          const list = found.get(key) ?? [];
          list.push({ text: segment.text, href: segment.href });
          found.set(key, list);
        }
      };
      (record.article?.blocks ?? []).forEach((block, blockIndex) => {
        if (block.kind === "p" || block.kind === "scenario") {
          collect(`block ${blockIndex} ${block.kind}`, block.segments);
        }
        if (block.kind === "h2" || block.kind === "h3") {
          collect(`block ${blockIndex} ${block.kind}`, block.segments ?? []);
        }
        if (block.kind === "ul") {
          block.items.forEach((item, itemIndex) => collect(`block ${blockIndex} ul ${itemIndex}`, item));
        }
        if (block.kind === "table") {
          block.head.forEach((cell, cellIndex) => collect(`block ${blockIndex} table head ${cellIndex}`, cell));
          block.rows.forEach((row, rowIndex) =>
            row.forEach((cell, cellIndex) => collect(`block ${blockIndex} table r${rowIndex}c${cellIndex}`, cell))
          );
        }
      });
      collect("title", record.article?.titleSegments ?? []);
      const wanted = new Map<string, { text: string; href: string }[]>();
      for (const entry of inventory.resolutions) {
        const key = locationKey(record, entry.location);
        expect(key, entry.location).toBeTruthy();
        if (!key) throw new Error(`missing location ${entry.location}`);
        const list = wanted.get(key) ?? [];
        list.push({ text: entry.text, href: entry.href });
        wanted.set(key, list);
      }
      // the per-location multisets bind text and destination per occurrence
      const canonical = (list: { text: string; href: string }[]) =>
        list.map((occurrence) => `${occurrence.href} ${occurrence.text}`).sort();
      expect([...wanted.keys()].sort()).toEqual([...found.keys()].sort());
      for (const [key, list] of wanted) {
        expect(canonical(list), key).toEqual(canonical(found.get(key) ?? []));
      }
    }
  });

  it("places each audited occurrence in the article exactly as recorded", () => {
    for (const entry of inventory.resolutions) {
      const inArticle = publishedArticles
        .flatMap((record) => cardHrefs(record))
        .filter((href) => href === entry.href).length;
      const audited = inventory.resolutions.filter(
        (candidate) => candidate.href === entry.href && candidate.external
      ).length;
      expect(inArticle, entry.href).toBe(audited);
    }
  });

  it("reconciles every remaining category individually under the owner policy", () => {
    // only the printing-wording decisions stay with the owner; every other
    // category is either linked to the printing the public feed plays or
    // excluded for a stated factual reason, never waived wholesale
    const hrefs = publishedArticles.flatMap((record) => cardHrefs(record));
    expect(hrefs).toContain("https://pocket.limitlesstcg.com/cards/B1/225"); // Copycat
    expect(hrefs).toContain("https://pocket.limitlesstcg.com/cards/B4/155"); // Rainbow Cave
    expect(hrefs).toContain("https://pocket.limitlesstcg.com/cards/B1/109"); // Chingling
    expect(hrefs).toContain("https://pocket.limitlesstcg.com/cards/A1/89"); // Greninja
    const pending = inventory.unresolved.map((entry) => entry.mention);
    expect(pending).toEqual([
      'title: "the two Charizards"',
      'heading "Which Charmander?"',
      'bare "Charmander" mentions',
    ]);
    for (const decision of inventory.unresolved) {
      expect(decision.reason.length).toBeGreaterThan(0);
      expect(decision.disposition).toMatch(/pending owner wording approval/);
    }
    const excluded = inventory.excluded.map((entry) => entry.mention);
    expect(excluded).toEqual(["Mega Greninja", "Darkrai-style end-of-turn damage", "quoted rules text"]);
    for (const entry of inventory.excluded) {
      expect(entry.reason.length).toBeGreaterThan(0);
    }
  });

  it("leaves a non-card external href without a preview", () => {
    expect(cardImageFromHref("https://pocket.limitlesstcg.com/decks")).toBeNull();
  });

  it("maps the b2b expansion page to the Charmeleon hub and its catalogue image", () => {
    const charmeleon = CARDS_BY_ID.get("b2b-008");
    if (!charmeleon) throw new Error("missing b2b-008");
    expect(cardHubFor(charmeleon)).toBe("charmeleon");
    expect(charmeleon.image).toMatch(/\/cards\/b2b\/008\.webp$/);
  });
});
