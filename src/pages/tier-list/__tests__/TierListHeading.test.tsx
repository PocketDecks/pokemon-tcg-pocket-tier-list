import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import i18n from "../../../i18n";
import TierListPage from "../TierListPage";

const decks = vi.hoisted(() => ({ value: [] as unknown[] }));

vi.mock("../../../app/use-decks", () => ({
  useDecks: () => ({ decks: decks.value, metaShareBySlug: null, status: "ready" }),
}));

vi.mock("../../../app/use-filters", () => ({
  useAccountState: () => "guest",
  windowAllowedForAccount: (_a: string, w: string) => w === "30d",
  default: () => ({
    energy: null,
    setEnergy: vi.fn(),
    includeEx: true,
    setIncludeEx: vi.fn(),
    deckAmount: 30,
    setDeckAmount: vi.fn(),
    sortBy: "power",
    setSortBy: vi.fn(),
    latestExpansionCards: null,
    setLatestExpansionCards: vi.fn(),
  }),
}));

vi.mock("../../../app/use-is-premium", () => ({ default: () => false, useAccountState: () => "guest" as const, windowAllowedForAccount: (_a: string, w: string) => w === "30d" }));
vi.mock("../../../ads/ContentReadyContext", () => ({ useMarkContentReady: vi.fn() }));
vi.mock("../../../ads/AdInContent", () => ({ default: () => null }));

const feedDeck = (cards: string[]) => ({
  id: "feed-deck",
  name: "feed-deck",
  lists: [{ cards, score: 0, strength: 0, energyIds: [], deckCode: null }],
  bestList: { cards: [], score: 0, energyIds: [], deckCode: null },
  score: 0,
  popularity: 0,
  strength: 0,
  expectedWinRate: 0.5,
  fieldCoverage: 0.5,
  powerScore: null,
  freqScore: 0,
  metaScore: null,
  percentOfGames: 0,
  iconPrimary: null,
  iconSecondary: null,
});

beforeAll(async () => {
  await i18n.changeLanguage("en");
});

beforeEach(() => {
  decks.value = [];
});

describe("TierListPage heading", () => {
  it("names the expansion the decks feed covers and its upper-cased id in the H1", () => {
    decks.value = [feedDeck(["2:c1-018"])];
    render(
      <MemoryRouter>
        <TierListPage />
      </MemoryRouter>
    );
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.textContent).toMatch(/^Pokémon TCG Pocket Tier List/);
    expect(heading.textContent).toContain("Dual Fusion");
  });

  it("shows a numbered set code with only its first letter capitalised", () => {
    decks.value = [feedDeck(["2:b4a-001"])];
    render(
      <MemoryRouter>
        <TierListPage />
      </MemoryRouter>
    );
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.textContent).toMatch(/^Pokémon TCG Pocket Tier List/);
    expect(heading.textContent).toContain("Team Rocket's Ambition");
  });

  it("uses the generic H1 while no expansion is covered", () => {
    render(
      <MemoryRouter>
        <TierListPage />
      </MemoryRouter>
    );
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Pokemon TCG Pocket Tier List");
  });
});
