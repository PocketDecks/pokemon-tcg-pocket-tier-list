import { describe, expect, it } from "vitest";
import {
  BLUESKY_IMAGE_MAX_BYTES,
  buildShareAltText,
  buildShareText,
  shareCardRows,
  shareOverviewLines,
  type ShareOverviewCard,
  type ShareOverviewLabels,
  type ShareOverviewModel,
} from "../share-overview";
import { deckHref } from "../deck-window-link";

const labels: ShareOverviewLabels = {
  winRate: "Win rate",
  metaShare: "Meta share",
  games: "Games",
  alternatives: "Alternatives",
  strong: "Strong against",
  weak: "Weak against",
  cards: "Cards",
};

const cards: ShareOverviewCard[] = [
  { name: "Charmander", count: 1, image: "https://cdn/cards/b1a-001.webp" },
  { name: "Charizard", count: 2, image: "https://cdn/cards/b1a-008.webp" },
  { name: "Charizard", count: 1, image: "https://cdn/cards/b1a-008.webp" },
  { name: "Entei ex", count: 2, image: "https://cdn/cards/b1a-012.webp" },
];

const model: ShareOverviewModel = {
  deckName: "Mega Charizard Y ex / Charizard",
  tierLabel: "S",
  tierColour: "#FF7F7F",
  winRate: 0.5,
  metaShare: 0.10713210953957268,
  games: 712,
  cards,
  alternatives: [
    { removed: "Blue's Provocation", added: "Copycat" },
    { removed: "Cyrus", added: "Sabrina" },
    { removed: "Poké Ball", added: "Pokédex" },
    { removed: "Energy Switch", added: "Earthen Vessel" },
  ],
  strong: [
    { name: "Hoopa ex / Mega Absol ex", winRate: 0.744 },
    { name: "Miraidon ex / Magnezone", winRate: 0.612 },
    { name: "Suicune ex / Baxcalibur", winRate: 0.58 },
  ],
  weak: [
    { name: "Mega Altaria ex / Espeon", winRate: 0.31 },
    { name: "Entei ex / Charizard", winRate: 0.42 },
    { name: "Mega Altaria ex / Greninja", winRate: 0.45 },
  ],
  contextLine: "20 Days · Last updated: 10 December 2026 at 21:01 UTC",
};

describe("shareOverviewLines", () => {
  it("builds the stat figures from the deck's own numbers", () => {
    const lines = shareOverviewLines(model, labels);

    expect(lines.stats).toEqual([
      { label: "Win rate", value: "50%" },
      { label: "Meta share", value: "10.7%" },
      { label: "Games", value: "712" },
    ]);
  });

  it("keeps up to ten alternatives and matchups each way, with swap quantities", () => {
    const lines = shareOverviewLines(
      {
        ...model,
        alternatives: [
          { removed: "Blue's Provocation", added: "Copycat" },
          { removed: "Flame Patch", added: "Earthen Vessel", removedCount: 2, addedCount: 2 },
        ],
        strong: Array.from({ length: 12 }, (_, index) => ({ name: `Opponent ${index}`, winRate: 0.9 })),
        weak: Array.from({ length: 12 }, (_, index) => ({ name: `Opponent ${index}`, winRate: 0.1 })),
      },
      labels
    );

    expect(lines.alternatives).toEqual([
      "− Blue's Provocation  →  + Copycat",
      "− Flame Patch ×2  →  + Earthen Vessel ×2",
    ]);
    expect(lines.strong).toHaveLength(10);
    expect(lines.weak).toHaveLength(10);
  });

  it("collapses repeats and orders heaviest first, keeping every distinct card", () => {
    const rows = shareCardRows(cards);

    expect(rows).toEqual([
      { name: "Charizard", count: 3, image: "https://cdn/cards/b1a-008.webp" },
      { name: "Entei ex", count: 2, image: "https://cdn/cards/b1a-012.webp" },
      { name: "Charmander", count: 1, image: "https://cdn/cards/b1a-001.webp" },
    ]);

    const many: ShareOverviewCard[] = Array.from({ length: 24 }, (_, index) => ({
      name: `Card ${index}`,
      count: 1,
      image: `https://cdn/cards/a1-${String(index).padStart(3, "0")}.webp`,
    }));
    expect(shareCardRows(many)).toHaveLength(24);
  });

  it("drops figures it does not have instead of printing empty values", () => {
    const lines = shareOverviewLines(
      { ...model, winRate: null, metaShare: null, games: null, cards: [], alternatives: [], strong: [], weak: [] },
      labels
    );

    expect(lines).toEqual({ stats: [], cards: [], alternatives: [], strong: [], weak: [], contextLine: "20 Days · Last updated: 10 December 2026 at 21:01 UTC" });
  });

  it("keeps the requested window valid in the shared link", () => {
    expect(buildShareText("Mega Charizard Y ex / Charizard", "https://pocketdecks.top", deckHref("charmander", "10d"))).toBe(
      "Mega Charizard Y ex / Charizard\nhttps://pocketdecks.top/deck/charmander/?window=10d"
    );
    expect(buildShareText("Mega Charizard Y ex / Charizard", "https://pocketdecks.top", deckHref("charmander", "30d"))).toBe(
      "Mega Charizard Y ex / Charizard\nhttps://pocketdecks.top/deck/charmander/?window=30d"
    );
    expect(buildShareText("Mega Charizard Y ex / Charizard", "https://pocketdecks.top", deckHref("charmander", "all"))).toBe(
      "Mega Charizard Y ex / Charizard\nhttps://pocketdecks.top/deck/charmander/?window=all"
    );
  });

  it("keeps the default-window link valid with its trailing slash", () => {
    expect(buildShareText("Mega Charizard Y ex / Charizard", "https://pocketdecks.top", deckHref("charmander", "20d"))).toBe(
      "Mega Charizard Y ex / Charizard\nhttps://pocketdecks.top/deck/charmander/"
    );
  });

  it("caps Bluesky images at the lexicon limit", () => {
    expect(BLUESKY_IMAGE_MAX_BYTES).toBe(2_000_000);
  });

  it("builds alt text from the model figures", () => {
    expect(buildShareAltText(model, labels)).toBe(
      "Mega Charizard Y ex / Charizard. 20 Days · Last updated: 10 December 2026 at 21:01 UTC. Win rate 50%. Meta share 10.7%. Games 712. Cards 6"
    );
  });

  it("omits missing context and figures from alt text", () => {
    expect(
      buildShareAltText({ ...model, winRate: null, metaShare: null, games: null, contextLine: null }, labels)
    ).toBe("Mega Charizard Y ex / Charizard. Cards 6");
  });
});
