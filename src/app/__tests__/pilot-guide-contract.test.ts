import { describe, expect, it } from "vitest";
import {
  applySubstitution,
  isPublished,
  validGuideRecord,
  validSubstitution,
} from "../pilot-guide-contract";
import type { PilotGuideArticle, PilotGuideRecord, Substitution } from "../pilot-guide-contract";

const articleRecord = (overrides: Partial<PilotGuideArticle>): PilotGuideRecord => {
    const base = {
      ...record(),
      gamePlan: [],
      substitutions: [],
      matchupNotes: [],
      article: {
        title: "Heading title",
        citations: ["Pinned gameplay export v5.5.2"],
        blocks: [
          {
            kind: "p",
            segments: [{ text: "Plain body." }],
          },
        ],
      } satisfies PilotGuideArticle,
    };
    return { ...base, article: { ...base.article, ...overrides } };
  };
// Real captured Hoopa list from best-decks.json, first list, prefix = count.
const hoopaCards = [
  "2:b4-103", "1:a1-087", "2:c1-041", "2:a1-089", "1:b1-151", "2:pa-007",
  "2:a2-150", "1:b1-223", "1:b1-225", "1:c1-127", "2:pa-005", "1:pa-002",
  "1:b3-147", "1:c1-123",
].map((entry) => {
  const [count, id] = entry.split(":");
  return { id, count: Number(count) };
});

const baseSub: Substitution = {
  sourceCards: hoopaCards,
  addCardId: "b1-151",
  addCount: 1,
  removeCardId: "b3-147",
  removeCount: 1,
  source: "official deck-building guide",
};

const record = (overrides: Partial<PilotGuideRecord> = {}): PilotGuideRecord => ({
  deckId: "hoopa-ex-b4-103&mega-absol-ex-b1-151",
  locale: "en",
  approved: true,
  reviewer: "project owner",
  reviewedAt: "2026-11-30",
  window: "20d",
  dataVersion: "bed50f687105a416",
  gamePlan: [{ text: "Frogadier puts a random Frogadier from deck onto the Bench", source: "gameplay v5.5.2" }],
  substitutions: [baseSub],
  matchupNotes: [{ text: "Observed rate over the selected window", source: "matchup-data.json" }],
  ...overrides,
});

describe("pilot guide legality from real source list", () => {
  it("applies a legal one-copy swap and keeps 20 cards with at most two of a name", () => {
    const result = applySubstitution(baseSub);
    expect(result).not.toBeNull();
    if (!result) throw new Error("substitution rejected");
    expect(result.reduce((sum, card) => sum + card.count, 0)).toBe(20);
    expect(validSubstitution(baseSub)).toBe(true);
  });

  it("rejects a third Cyrus even when summary fields claim two copies", () => {
    const thirdCyrus: Substitution = { ...baseSub, addCardId: "a2-150", removeCardId: "c1-123" };
    expect(applySubstitution(thirdCyrus)).toBeNull();
    expect(validSubstitution(thirdCyrus)).toBe(false);
  });

  it("rejects a source list whose transformed total is not 20", () => {
    const shortSource = hoopaCards.slice(0, -1);
    expect(validSubstitution({ ...baseSub, sourceCards: shortSource })).toBe(false);
  });

  it("rejects an unbalanced 100-copy addition", () => {
    expect(validSubstitution({ ...baseSub, addCount: 100 })).toBe(false);
  });

  it("rejects fractional quantities", () => {
    expect(validSubstitution({ ...baseSub, addCount: 0.5, removeCount: 0.5 })).toBe(false);
  });

  it("rejects infinite quantities", () => {
    expect(validSubstitution({ ...baseSub, addCount: Infinity, removeCount: Infinity })).toBe(false);
  });

  it("rejects unequal counts that change the deck size", () => {
    expect(validSubstitution({ ...baseSub, addCount: 2, removeCount: 1 })).toBe(false);
  });

  it("rejects empty card identifiers", () => {
    expect(validSubstitution({ ...baseSub, addCardId: "", removeCardId: "" })).toBe(false);
  });

  it("rejects an unknown card id", () => {
    expect(validSubstitution({ ...baseSub, addCardId: "not-a-card" })).toBe(false);
  });

  it("rejects removing more copies than the source list contains", () => {
    expect(validSubstitution({ ...baseSub, removeCount: 5 })).toBe(false);
  });

  it("rejects an approved but empty record", () => {
    const empty = record({ gamePlan: [], substitutions: [], matchupNotes: [] });
    expect(validGuideRecord(empty)).toBe(false);
    expect(isPublished(empty)).toBe(false);
  });

  it("rejects uncited game-plan text", () => {
    expect(validGuideRecord(record({ gamePlan: [{ text: "lead with Greninja", source: "  " }] }))).toBe(false);
  });

  it("rejects an approved record missing review metadata", () => {
    expect(validGuideRecord(record({ reviewedAt: "" }))).toBe(false);
    expect(validGuideRecord(record({ reviewer: "" }))).toBe(false);
  });

  it("keeps an unsigned draft unpublished and publishes a valid approved record", () => {
    expect(isPublished(record({ approved: false }))).toBe(false);
    expect(isPublished(record())).toBe(true);
  });

  it("never publishes a record whose substitution is illegal", () => {
    const bad = { ...baseSub, addCardId: "a2-150", removeCardId: "c1-123" };
    expect(isPublished(record({ substitutions: [bad] }))).toBe(false);
  });

  it("rejects a third Cyrus added through a different printing of the same name", () => {
    const alternate = { ...baseSub, addCardId: "a4b-326", removeCardId: "c1-123" };
    expect(applySubstitution(alternate)).toBeNull();
    expect(validSubstitution(alternate)).toBe(false);
  });

  // Real captured Entei list: two Basic Pokémon and eighteen Trainer cards.
  const enteiCards = [
    { id: "a4a-010", count: 2 }, { id: "pa-007", count: 2 }, { id: "c1-127", count: 2 },
    { id: "a2-150", count: 2 }, { id: "a2b-070", count: 1 }, { id: "a1-225", count: 1 },
    { id: "b2-145", count: 2 }, { id: "b1-217", count: 2 }, { id: "a3a-064", count: 1 },
    { id: "pa-005", count: 1 }, { id: "c1-123", count: 2 }, { id: "b4-155", count: 2 },
  ];

  it("rejects a substitution that removes the last Basic Pokémon", () => {
    const allTrainer: Substitution = {
      sourceCards: enteiCards,
      addCardId: "b1-223",
      addCount: 2,
      removeCardId: "a4a-010",
      removeCount: 2,
      source: "official deck-building guide",
    };
    expect(applySubstitution(allTrainer)).toBeNull();
    expect(validSubstitution(allTrainer)).toBe(false);
    expect(isPublished(record({ substitutions: [allTrainer] }))).toBe(false);
  });

  it("publishes an approved article record without fabricated list sections", () => {
    const articleRecord: PilotGuideRecord = {
      ...record({ gamePlan: [], substitutions: [], matchupNotes: [] }),
      article: {
        title: "Mega Charizard Y ex, Entei and the two Charizards",
        citations: ["Pinned gameplay export v5.5.2", "Captured 20-day snapshot"],
        blocks: [
          { kind: "h2", text: "The list" },
          {
            kind: "p",
            segments: [
              { text: "Opening plan for the deck page." },
              { text: "Deck profile", href: "/deck/mega-charizard-y-ex-b1a-014&charizard-c1-018/" },
              { text: "Card reference", href: "https://pocket.limitlesstcg.com/cards/B1a/14", external: true },
            ],
          },
          { kind: "scenario", segments: [{ text: "Worked example with prerequisites." }] },
          {
            kind: "table",
            head: [[{ text: "Count" }], [{ text: "Card" }]],
            rows: [[[{ text: "2" }], [{ text: "Charmander" }]]],
          },
        ],
      },
    };
    expect(validGuideRecord(articleRecord)).toBe(true);
    expect(isPublished(articleRecord)).toBe(true);
  });

  it("rejects an article whose internal link is not a deck route", () => {
    const articleRecord: PilotGuideRecord = {
      ...record({ gamePlan: [], substitutions: [], matchupNotes: [] }),
      article: {
        title: "Unsafe internal link",
        citations: ["Pinned gameplay export v5.5.2"],
        blocks: [{ kind: "p", segments: [{ text: "Bad link", href: "/card/b1a-014" }] }],
      },
    };
    expect(isPublished(articleRecord)).toBe(false);
  });

  it("rejects an article whose external link is not https", () => {
    const articleRecord: PilotGuideRecord = {
      ...record({ gamePlan: [], substitutions: [], matchupNotes: [] }),
      article: {
        title: "Insecure external link",
        citations: ["Pinned gameplay export v5.5.2"],
        blocks: [{ kind: "p", segments: [{ text: "Bad link", href: "http://pocket.limitlesstcg.com/cards/B1a/14", external: true }] }],
      },
    };
    expect(isPublished(articleRecord)).toBe(false);
  });

  it("rejects an article body without blocks", () => {
    const articleRecord: PilotGuideRecord = {
      ...record({ gamePlan: [], substitutions: [], matchupNotes: [] }),
      article: { title: "Empty body", citations: ["Pinned gameplay export v5.5.2"], blocks: [] },
    };
    expect(isPublished(articleRecord)).toBe(false);
  });

  it("publishes a cited article with empty legacy sections unchanged", () => {
    const articleRecord: PilotGuideRecord = {
      ...record({ gamePlan: [], substitutions: [], matchupNotes: [] }),
      article: {
        title: "Cited control",
        citations: ["Pinned gameplay export v5.5.2"],
        blocks: [{ kind: "p", segments: [{ text: "A single cited paragraph." }] }],
      },
    };
    expect(validGuideRecord(articleRecord)).toBe(true);
    expect(isPublished(articleRecord)).toBe(true);
  });

  it("refuses publication when an article has no citation metadata", () => {
    const uncited: PilotGuideRecord = {
      ...record({ gamePlan: [], substitutions: [], matchupNotes: [] }),
      article: {
        title: "Uncited control",
        blocks: [{ kind: "p", segments: [{ text: "A single approved paragraph." }] }],
      },
    };
    expect(validGuideRecord(uncited)).toBe(false);
    expect(isPublished(uncited)).toBe(false);
  });

  it("refuses publication when an article's citations array is empty", () => {
    const emptyCitations: PilotGuideRecord = {
      ...record({ gamePlan: [], substitutions: [], matchupNotes: [] }),
      article: {
        title: "Empty citations",
        citations: [],
        blocks: [{ kind: "p", segments: [{ text: "A single approved paragraph." }] }],
      },
    };
    expect(validGuideRecord(emptyCitations)).toBe(false);
    expect(isPublished(emptyCitations)).toBe(false);
  });

  it("refuses publication when a citation entry is blank", () => {
    const blankCitation: PilotGuideRecord = {
      ...record({ gamePlan: [], substitutions: [], matchupNotes: [] }),
      article: {
        title: "Blank citation",
        citations: ["Pinned gameplay export v5.5.2", "   "],
        blocks: [{ kind: "p", segments: [{ text: "A single approved paragraph." }] }],
      },
    };
    expect(validGuideRecord(blankCitation)).toBe(false);
    expect(isPublished(blankCitation)).toBe(false);
  });

  it("accepts a substitution that keeps at least one Basic Pokémon", () => {
    const keepsBasic: Substitution = {
      sourceCards: enteiCards,
      addCardId: "b1-223",
      addCount: 1,
      removeCardId: "a4a-010",
      removeCount: 1,
      source: "official deck-building guide",
    };
    const result = applySubstitution(keepsBasic);
    expect(result).not.toBeNull();
    if (!result) throw new Error("substitution rejected");
    const basics = result.filter((card) => card.id === "a4a-010");
    expect(basics).toEqual([{ id: "a4a-010", count: 1 }]);
    expect(validSubstitution(keepsBasic)).toBe(true);
  });
});

describe("link annotations in headings, titles and expansion routes", () => {
  // typed against the record shape: a misspelt key such as titleSegmants
  // fails the typecheck instead of silently passing the test

  it("accepts an expansion-list route as an internal segment destination", () => {
    const annotated = articleRecord({
      blocks: [
        {
          kind: "p",
          segments: [
            { text: "Set mention: " },
            { text: "Crimson Blaze", href: "/expansion-list/b1a/" },
            { text: "." },
          ],
        },
      ],
    });
    expect(isPublished(annotated)).toBe(true);
  });

  it("accepts a heading with link segments alongside its plain text", () => {
    const annotated = articleRecord({
      blocks: [
        {
          kind: "h2",
          text: "When Entei stays in front",
          segments: [
            { text: "When " },
            { text: "Entei", href: "https://pocket.limitlesstcg.com/cards/A4a/10", external: true },
            { text: " stays in front" },
          ],
        },
        { kind: "p", segments: [{ text: "Plain body." }] },
      ],
    });
    expect(isPublished(annotated)).toBe(true);
  });

  it("rejects a heading whose segments would render blank", () => {
    const empty = articleRecord({
      blocks: [{ kind: "h2", text: "When Entei stays in front", segments: [] }],
    });
    expect(isPublished(empty)).toBe(false);
    const blank = articleRecord({
      blocks: [{ kind: "h2", text: "When Entei stays in front", segments: [{ text: " " }] }],
    });
    expect(isPublished(blank)).toBe(false);
    // the plain-text heading stays publishable: the check is on supplied
    // segments, not on the presence of the annotation array
    const plain = articleRecord({ blocks: [{ kind: "h2", text: "When Entei stays in front" }] });
    expect(isPublished(plain)).toBe(true);
  });

  it("accepts annotated title segments next to the plain SEO title", () => {
    const annotated = articleRecord({
      titleSegments: [
        { text: "Mega Charizard Y ex", href: "https://pocket.limitlesstcg.com/cards/B1a/14", external: true },
        { text: " title" },
      ],
    });
    expect(isPublished(annotated)).toBe(true);
  });

  it("validates the supplied title segments rather than a default", () => {
    // a supplied segments array with an empty-text member must reach the
    // decision: the record is rejected because of what the fixture supplied,
    // not because some fallback decided for it
    const bad = articleRecord({
      titleSegments: [{ text: "" }, { text: " title" }],
    });
    expect(isPublished(bad)).toBe(false);
  });

  it("rejects an empty title segment array that would render a blank heading", () => {
    const annotated = articleRecord({ titleSegments: [] });
    expect(isPublished(annotated)).toBe(false);
  });

  it("keeps a legacy record without title segments publishable", () => {
    const legacy = articleRecord({ titleSegments: undefined });
    expect(isPublished(legacy)).toBe(true);
  });

  it("still rejects an internal link outside deck and expansion routes", () => {
    const annotated = articleRecord({
      blocks: [{ kind: "p", segments: [{ text: "Bad link", href: "/card/b1a-014" }] }],
    });
    expect(isPublished(annotated)).toBe(false);
  });

  it("rejects an empty segment that annotation merging might leave behind", () => {
    const annotated = articleRecord({
      blocks: [
        { kind: "p", segments: [{ text: " " }, { text: "Next" }] },
      ],
    });
    expect(isPublished(annotated)).toBe(false);
  });
});
