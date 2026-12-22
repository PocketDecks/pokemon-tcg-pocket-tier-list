import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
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

const deck = (id: string, iconName: string, powerScore: number | null) => ({
  id,
  name: id,
  lists: [],
  bestList: { cards: [], score: 0, energyIds: [], deckCode: null },
  score: 0,
  popularity: 0,
  strength: 0,
  expectedWinRate: 0.5,
  fieldCoverage: powerScore === null ? 0.1 : 0.9,
  powerScore,
  freqScore: 0,
  metaScore: powerScore,
  percentOfGames: 0.01,

  iconPrimary: card(`${id}-icon`, iconName),
  iconSecondary: null,
});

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
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }) }));
vi.mock("../../../components/LastUpdated", () => ({ default: () => null }));

describe("TierListPage meta window selector", () => {
  it("shows the window toggle with the 30-day default selected", () => {
    decks.value = [deck("ranked-deck", "Ranked Icon", 80)];

    render(
      <MemoryRouter>
        <TierListPage />
      </MemoryRouter>
    );

    const group = screen.getByRole("group", { name: "window.label" });
    expect(group).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /window\.30d/ })
    ).toHaveAttribute("aria-pressed", "true");
  });
});
