import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import i18n from "../../../i18n";
import TierListPage from "../TierListPage";

const card = (id: string, name: string) => ({
  id,
  name,
  rarity: "",
  pack: "",
  type: "",
  supertype: "",
  health: null,
  stage: null,
  image: `${id}.webp`,
  ex: false,
  set: "",
  deckBuilderNr: null,
});

const state = vi.hoisted(() => ({
  decks: [] as unknown[],
  rawDecks: [] as unknown[],
  metaShareUnavailable: false,
  energy: null as string | null,
  setEnergy: vi.fn(),
}));

vi.mock("../../../app/use-decks", () => ({
  useDecks: () => ({
    decks: state.decks,
    rawDecks: state.rawDecks,
    metaShareBySlug: null,
    metaShareUnavailable: state.metaShareUnavailable,
    status: "ready",
  }),
}));

vi.mock("../../../app/use-filters", () => ({
  useAccountState: () => "guest",
  windowAllowedForAccount: (_account: string, window: string) => window === "30d",
  default: () => ({
    energy: state.energy,
    setEnergy: state.setEnergy,
    pokemonType: null,
    setPokemonType: vi.fn(),
    pokemonTypeMode: "include",
    setPokemonTypeMode: vi.fn(),
    builtOnEnergy: null,
    setBuiltOnEnergy: vi.fn(),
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

vi.mock("../../../app/deck-filters", () => ({
  attackingEnergiesForLists: () => ["Water"],
  builtOnEnergiesForLists: () => ["Water"],
  pokemonTypesForLists: () => ["Water"],
}));

vi.mock("../../../app/use-is-premium", () => ({
  default: () => false,
  useAccountState: () => "guest",
  windowAllowedForAccount: (_account: string, window: string) => window === "30d",
}));

vi.mock("../../../ads/ContentReadyContext", () => ({ useMarkContentReady: vi.fn() }));
vi.mock("../../../ads/AdInContent", () => ({ default: () => null }));

beforeAll(async () => {
  await i18n.changeLanguage("en");
});

beforeEach(() => {
  state.decks = [];
  state.rawDecks = [];
  state.metaShareUnavailable = false;
  state.energy = null;
  state.setEnergy.mockClear();
});

describe("TierListPage filter and statistics states", () => {
  it("clears an attacking-energy filter when the active window no longer offers it", () => {
    state.rawDecks = [{ name: "alpha-b1-001", lists: [{ cards: ["2:a1-001"] }] }];
    state.energy = "Fire";

    render(
      <MemoryRouter>
        <TierListPage />
      </MemoryRouter>
    );

    expect(state.setEnergy).toHaveBeenCalledWith(null);
  });

  it("names the window when the meta-share payload fails", () => {
    state.metaShareUnavailable = true;
    state.decks = [
      {
        id: "ranked-deck",
        name: "ranked-deck",
        lists: [],
        bestList: { cards: [], score: 0, energyIds: [], deckCode: null },
        score: 0,
        popularity: 0,
        strength: 0,
        expectedWinRate: 0.5,
        fieldCoverage: 0.9,
        powerScore: 80,
        freqScore: 0,
        metaScore: 80,
        percentOfGames: 0.01,
        iconPrimary: card("ranked-icon", "Ranked Icon"),
        iconSecondary: null,
      },
    ];

    render(
      <MemoryRouter>
        <TierListPage />
      </MemoryRouter>
    );

    expect(
      screen.getByText("Meta share and match counts are unavailable for the 30d window right now.")
    ).toHaveAttribute("role", "status");
  });
});
