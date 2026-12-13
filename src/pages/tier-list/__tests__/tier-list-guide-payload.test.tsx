/**
 * The cold tier-list load must not pull the guide article payload: the badge
 * decides from the manifest, and the full content module (which bundles the
 * article JSON) is fetched only on the deck route.
 */

import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import i18n from "../../../i18n";
import TierListPage from "../TierListPage";

// every attempt to import the article payload module is recorded, so a
// preload that swallows the rejection cannot hide the fetch from this test
const payloadImports = vi.hoisted(() => ({ count: 0 }));

vi.mock("../../../content/pilot-guides", () => {
  payloadImports.count += 1;
  return { pilotGuides: [], pilotGuideByDeckId: new Map() };
});

// the article JSON is the bytes that matter, and a manifest that imports it
// directly would bypass the wrapper mock above: counting this boundary too
// means an article pulled onto the cold route cannot pass unnoticed
vi.mock("../../../content/mega-charizard-y-guide.json", async () => {
  payloadImports.count += 1;
  const actual = await vi.importActual<{ default: unknown }>(
    "../../../content/mega-charizard-y-guide.json"
  );
  return actual;
});

const decks = vi.hoisted(() => ({ value: [] as unknown[] }));

vi.mock("../../../app/use-decks", () => ({
  useDecks: () => ({ decks: decks.value, metaShareBySlug: null, status: "ready" }),
}));

vi.mock("../../../app/use-expansions", () => ({
  useExpansions: () => ({ expansions: [], status: "ready" }),
  latestBestListExpansion: () => null,
  latestCoveredExpansion: () => null,
}));

vi.mock("../../../app/use-filters", () => ({
  default: () => ({
    filters: { window: "20d", expansion: null, energy: null, includeEx: true, sortBy: "power" },
    setFilter: vi.fn(),
  }),
}));

vi.mock("../../../app/use-is-premium", () => ({ default: () => false, useAccountState: () => "guest" as const, windowAllowedForAccount: (_a: string, w: string) => w === "30d" }));
vi.mock("../../../ads/ContentReadyContext", () => ({ useMarkContentReady: vi.fn() }));
vi.mock("../../../ads/AdInContent", () => ({ default: () => null }));

const feedDeck = (id: string) => ({
  id,
  name: id,
  lists: [],
  bestList: { cards: [], score: 0, energyIds: [], deckCode: null },
  score: 0,
  popularity: 0,
  strength: 0,
  expectedWinRate: 0.5,
  fieldCoverage: 0.9,
  powerScore: 70,
  freqScore: 0,
  metaScore: 60,
  percentOfGames: 0.01,
  iconPrimary: {
    id: `${id}-icon`,
    images: { large: `https://x/${id}-icon-large.png`, small: `https://x/${id}-icon-small.png`, thumb: `https://x/${id}-icon-thumb.png` },
    name: "icon",
    supertype: "Pokémon",
  },
  iconSecondary: null,
});

beforeAll(async () => {
  await i18n.changeLanguage("en");
});

describe("tier list keeps the guide article out of its payload", () => {
  it("renders its guide badge without importing the article payload module", async () => {
    // the published guide's deck is on the feed, so the manifest-backed badge
    // decision has something to fire on
    decks.value = [
      feedDeck("mega-charizard-y-ex-b1a-014&charizard-c1-018"),
      feedDeck("feed-deck"),
    ];
    render(
      <MemoryRouter initialEntries={["/tier-list/"]}>
        <TierListPage />
      </MemoryRouter>
    );
    // the manifest-backed badge decision fires for the published deck only
    const badges = screen.getAllByTitle("Guide available");
    expect(badges.length).toBe(1);
    // let any deferred import settle, then prove the module was never asked
    // for: a preload that swallowed its own rejection still counts here
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(payloadImports.count).toBe(0);
  });
});
