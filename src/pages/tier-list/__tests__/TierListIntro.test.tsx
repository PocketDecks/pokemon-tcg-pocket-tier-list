import { beforeEach, describe, expect, it, vi } from "vitest";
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
  iconName: name,
});

const decks = vi.hoisted(() => ({ value: [] as unknown[] }));
const rawDecks = vi.hoisted(() => ({ value: [] as unknown[] }));

vi.mock("../../../app/use-decks", () => ({
  useDecks: () => ({ decks: decks.value, rawDecks: rawDecks.value, metaShareBySlug: null, status: "ready" }),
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

const i18nReady = vi.hoisted(async () => {
  const i18next = (await import("i18next")).default;
  const { initReactI18next } = await import("react-i18next");
  const translation = (await import("../../../locales/en_translation.json")).default;
  const seo = (await import("../../../locales/en_seo.json")).default;
  await i18next.use(initReactI18next).init({
    lng: "en",
    resources: { en: { translation, seo } },
    interpolation: { escapeValue: false },
  });
  return seo;
});

describe("tier list expansion sentence", () => {
  const coveredDeck = {
    id: "alpha",
    name: "alpha",
    lists: [{ cards: [card("c1-001", "Higher")], score: 1, energyIds: [], deckCode: null }],
    bestList: { cards: [card("c1-001", "Higher")], score: 1, energyIds: [], deckCode: null },
    score: 1,
    popularity: 0,
    strength: 0,
    expectedWinRate: 0.5,
    fieldCoverage: 0.9,
    powerScore: 80,
    freqScore: 0,
    metaScore: 80,
    percentOfGames: 0.01,
    iconPrimary: card("alpha-icon", "Alpha"),
    iconSecondary: null,
  };

  beforeEach(() => {
    decks.value = [coveredDeck];
    rawDecks.value = [{ name: "alpha-c1-001", lists: [{ score: 1, cards: ["2:c1-001"] }] }];
  });

  it("keeps the intro paragraph on its main-branch text", async () => {
    const seo = await i18nReady;
    render(
      <MemoryRouter>
        <TierListPage />
      </MemoryRouter>
    );
    const paragraph = [...document.querySelectorAll("p")].find((node) =>
      node.textContent?.startsWith("Pokémon TCG Pocket deck tier list")
    );
    expect(paragraph?.textContent).toBe(seo.tierList.intro);
  });

  it("links the newest expansion in its own sentence", async () => {
    await i18nReady;
    render(
      <MemoryRouter>
        <TierListPage />
      </MemoryRouter>
    );
    expect(document.querySelector('a[href="/expansion-list/c1/"]')).toHaveAttribute(
      "href",
      "/expansion-list/c1/"
    );
    expect(document.querySelector('a[href="/expansion-list/c1/"]')?.textContent).toContain("Dual Fusion");
  });

  it("does not link a set present only in a non-best raw list", async () => {
    await i18nReady;
    rawDecks.value = [
      {
        name: "alpha-deck",
        lists: [
          { score: 1, cards: ["1:a1-001"] },
          { score: 0.2, cards: ["1:c1-001"] },
        ],
      },
    ];
    render(
      <MemoryRouter>
        <TierListPage />
      </MemoryRouter>
    );
    expect(document.querySelector('a[href="/expansion-list/c1/"]')).toBeNull();
    expect(document.querySelector('a[href="/expansion-list/a1/"]')).not.toBeNull();
    expect(document.querySelector('a[href="/expansion-list/a1/"]')?.textContent).toContain("Genetic Apex");
  });

  it("renders no expansion sentence when no set has best-list coverage", async () => {
    await i18nReady;
    rawDecks.value = [];
    render(
      <MemoryRouter>
        <TierListPage />
      </MemoryRouter>
    );
    expect(screen.queryByRole("link", { name: /cards and decks$/ })).toBeNull();
  });
});
