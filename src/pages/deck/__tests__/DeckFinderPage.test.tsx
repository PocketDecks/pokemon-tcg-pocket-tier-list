import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { DecksProvider } from "../../../contexts/DecksContext";
import MissingContextProvider from "../../../components/MissingContext";
import FilterContextProvider from "../../../components/FilterContext";
import { UIProvider } from "../../../contexts/UIContext";
import { ContentReadyProvider } from "../../../ads/ContentReadyContext";
import DeckFinderPage from "../DeckFinderPage";
import { AuthContext } from "../../../contexts/AuthContext";
import { EntitlementContext } from "../../../contexts/entitlement-state";
import i18n from "../../../i18n";
import rawCards from "../../../app/__fixtures__/cards.json";
import { testUser } from "../../../test-utils/auth";

vi.mock("../../../app/use-is-premium", () => ({
  __esModule: true,
  default: () => false,
  useAccountState: () => "free",
  windowAllowedForAccount: () => true,
}));

interface FinderAuthValue {
  user: { uid: string } | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
}

const finderAuth = vi.hoisted(() => ({
  value: { user: { uid: "u1" }, loading: false, signInWithGoogle: vi.fn() } as FinderAuthValue,
}));

vi.mock("../../../app/use-auth", () => ({
  useAuth: () => finderAuth.value,
}));

vi.mock("../../../app/use-expansions", () => ({
  __esModule: true,
  default: () => [],
}));

vi.mock("../../../ads/AdInContent", () => ({
  __esModule: true,
  default: () => null,
}));

const DECK_ID = "venusaur-a1-004&bulbasaur-a1-001";
const DECKS_JSON = [
  {
    name: DECK_ID,
    lists: [{ cards: ["2:a1-004", "1:a1-219"], score: 10, strength: 5 }],
    percentOfGames: 50,
    popularity: 100,
    expectedWinRate: 0.5,
    fieldCoverage: 1,
    powerScore: 80,
    freqScore: 100,
    metaScore: 90,
  },
];
const MATCHUP_JSON = { [DECK_ID]: [] };
const BASELINE_DECK_ID = "bulbasaur-a1-001";
const GLOBAL_LEADER_ID = "venusaur-a1-004";
const GLOBAL_DECKS_JSON = [
  {
    name: BASELINE_DECK_ID,
    lists: [{ cards: ["1:a1-219"], score: 10, strength: 5 }],
    percentOfGames: 50,
    popularity: 100,
    expectedWinRate: 0.5,
    fieldCoverage: 1,
    powerScore: 80,
    freqScore: 100,
    metaScore: 90,
  },
  {
    name: GLOBAL_LEADER_ID,
    lists: [{ cards: ["2:a1-004"], score: 11, strength: 6 }],
    percentOfGames: 60,
    popularity: 110,
    expectedWinRate: 0.5,
    fieldCoverage: 1,
    powerScore: 100,
    freqScore: 100,
    metaScore: 100,
  },
];

const jsonResponse = (body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body)));

const renderFinder = (entry = "/deck") =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AuthContext.Provider value={{ user: finderAuth.value.user ? testUser({ uid: finderAuth.value.user.uid }) : null, loading: false, signInFailed: false, signInWithGoogle: finderAuth.value.signInWithGoogle, signOut: async () => {} }}>
        <EntitlementContext.Provider value={{ status: "free", expiresAt: null }}>
      <UIProvider>
        <MissingContextProvider>
          <FilterContextProvider>
            <ContentReadyProvider>
              <DecksProvider>
                <MemoryRouter initialEntries={[entry]}>
                  <Routes>
                    <Route path="/deck" element={<DeckFinderPage />} />
                    <Route path="/ja/deck" element={<DeckFinderPage />} />
                  </Routes>
                </MemoryRouter>
              </DecksProvider>
            </ContentReadyProvider>
          </FilterContextProvider>
        </MissingContextProvider>
      </UIProvider>
        </EntitlementContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );

describe("DeckFinderPage", () => {
  beforeAll(async () => {
    await i18n.init();
    await i18n.changeLanguage("en");
    await i18n.loadNamespaces("translation");
  });

  beforeEach(() => {
    window.localStorage.clear();
    vi.spyOn(global, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith("best-decks.json") || url.endsWith("best-decks-30d.json")) return jsonResponse(DECKS_JSON);
      if (url.endsWith("matchup-data.json") || url.endsWith("matchup-data-30d.json")) return jsonResponse(MATCHUP_JSON);
      if (url.endsWith("meta-share.json") || url.endsWith("meta-share-30d.json")) {
        return jsonResponse({
          generatedAt: "2026-08-24T00:00:00Z",
          windowDays: 7,
          decks: [],
        });
      }
      return jsonResponse(rawCards);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows a loading placeholder while matchup data loads", async () => {
    let resolveMatchups!: (response: Response) => void;
    vi.spyOn(global, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith("best-decks.json") || url.endsWith("best-decks-30d.json")) return jsonResponse(DECKS_JSON);
      if (url.endsWith("matchup-data.json") || url.endsWith("matchup-data-30d.json")) {
        return new Promise((resolve) => { resolveMatchups = resolve; });
      }
      if (url.endsWith("meta-share.json") || url.endsWith("meta-share-30d.json")) {
        return jsonResponse({ generatedAt: "2026-08-24T00:00:00Z", windowDays: 7, decks: [] });
      }
      return jsonResponse(rawCards);
    });
    renderFinder();

    expect(await screen.findByRole("button", { name: /Venusaur ex/ })).toBeInTheDocument();

    const placeholder = screen.getByTestId("win-rate-placeholder");
    expect(placeholder).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryAllByLabelText("Loading matchup")).toHaveLength(0);

    resolveMatchups(await jsonResponse(MATCHUP_JSON));
  });

  it("shows an unavailable message when matchup data fails", async () => {
    vi.spyOn(global, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith("best-decks.json") || url.endsWith("best-decks-30d.json")) return jsonResponse(DECKS_JSON);
      if (url.endsWith("matchup-data.json") || url.endsWith("matchup-data-30d.json")) return Promise.reject(new Error("network down"));
      if (url.endsWith("meta-share.json") || url.endsWith("meta-share-30d.json")) {
        return jsonResponse({ generatedAt: "2026-08-24T00:00:00Z", windowDays: 7, decks: [] });
      }
      return jsonResponse(rawCards);
    });
    renderFinder();

    expect(await screen.findAllByText("Matchup data for the 30d window didn't load. Refresh the page to try again.", {}, { timeout: 3000 })).toHaveLength(1);
    expect(screen.getByRole("button", { name: /Venusaur ex/ })).toBeInTheDocument();
  });

  it("shows the overall win rate when a deck has only its Total row", async () => {
    vi.spyOn(global, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith("best-decks.json") || url.endsWith("best-decks-30d.json")) return jsonResponse(DECKS_JSON);
      if (url.endsWith("matchup-data.json") || url.endsWith("matchup-data-30d.json")) {
        return jsonResponse({ [DECK_ID]: [{ name: "Total", winRate: 0.56, totalGames: 400 }] });
      }
      if (url.endsWith("meta-share.json") || url.endsWith("meta-share-30d.json")) {
        return jsonResponse({ generatedAt: "2026-08-24T00:00:00Z", windowDays: 7, decks: [] });
      }
      return jsonResponse(rawCards);
    });
    renderFinder();

    expect(await screen.findByText("56%")).toBeInTheDocument();
    expect(screen.queryByText("Matchup data for the 30d window didn't load. Refresh the page to try again.")).not.toBeInTheDocument();
  });

  it("lists the next strongest decks under the recommended list, linking to each deck page", async () => {
    vi.spyOn(global, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith("best-decks.json") || url.endsWith("best-decks-30d.json")) return jsonResponse(GLOBAL_DECKS_JSON);
      if (url.endsWith("matchup-data.json") || url.endsWith("matchup-data-30d.json")) {
        return jsonResponse({ [BASELINE_DECK_ID]: [], [GLOBAL_LEADER_ID]: [] });
      }
      if (url.endsWith("meta-share.json") || url.endsWith("meta-share-30d.json")) {
        return jsonResponse({ generatedAt: "2026-08-24T00:00:00Z", windowDays: 7, decks: [] });
      }
      return jsonResponse(rawCards);
    });
    renderFinder();

    expect(await screen.findByRole("heading", { name: "Other strong decks" })).toBeInTheDocument();
    const shelfLink = screen.getByRole("link", { name: /Bulbasaur/ });
    expect(shelfLink.getAttribute("href")).toBe("/deck/bulbasaur-a1-001/");
  });

  it("keeps null-score decks out of the strong-decks shelf", async () => {
    const thirdDeck = {
      name: "erika-a1-219",
      lists: [{ cards: ["1:a1-219"], score: 9, strength: 4 }],
      percentOfGames: 40,
      popularity: 90,
      expectedWinRate: 0.48,
      fieldCoverage: 1,
      powerScore: 60,
      freqScore: 90,
      metaScore: 80,
    };
    const decksWithNullScore = [...GLOBAL_DECKS_JSON, thirdDeck].map((deck) =>
      deck.name === BASELINE_DECK_ID ? { ...deck, powerScore: null } : deck
    );
    vi.spyOn(global, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith("best-decks.json") || url.endsWith("best-decks-30d.json")) return jsonResponse(decksWithNullScore);
      if (url.endsWith("matchup-data.json") || url.endsWith("matchup-data-30d.json")) {
        return jsonResponse({ [BASELINE_DECK_ID]: [], [GLOBAL_LEADER_ID]: [] });
      }
      if (url.endsWith("meta-share.json") || url.endsWith("meta-share-30d.json")) {
        return jsonResponse({ generatedAt: "2026-08-24T00:00:00Z", windowDays: 7, decks: [] });
      }
      return jsonResponse(rawCards);
    });
    renderFinder();

    expect(await screen.findByRole("button", { name: /Venusaur ex/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Erika/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Bulbasaur/ })).not.toBeInTheDocument();
  });

  it("uses the tier-list leader as the relative-strength baseline", async () => {
    vi.spyOn(global, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith("best-decks.json") || url.endsWith("best-decks-30d.json")) return jsonResponse(GLOBAL_DECKS_JSON);
      if (url.endsWith("matchup-data.json") || url.endsWith("matchup-data-30d.json")) {
        return jsonResponse({ [BASELINE_DECK_ID]: [], [GLOBAL_LEADER_ID]: [] });
      }
      if (url.endsWith("meta-share.json") || url.endsWith("meta-share-30d.json")) {
        return jsonResponse({ generatedAt: "2026-08-24T00:00:00Z", windowDays: 7, decks: [] });
      }
      return jsonResponse(rawCards);
    });
    renderFinder();

    fireEvent.click(await screen.findByRole("button", { name: /Venusaur ex/ }));
    expect(await screen.findByText("Relative Strength 80%")).toBeInTheDocument();
  });

  it("gives the finder page one game-specific H1 and keeps the deck name as an H2", async () => {
    renderFinder();

    await screen.findByRole("button", { name: /Venusaur ex/ });

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Pokémon TCG Pocket Best Deck Finder" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Venusaur ex / Bulbasaur" })).toBeInTheDocument();
  });

  it("keeps the recommended deck from replacing the finder page head tags", async () => {
    renderFinder();

    await screen.findByRole("button", { name: /Venusaur ex/ });

    expect(
      [...document.head.querySelectorAll<HTMLMetaElement>('meta[property="og:url"]')]
        .some(({ content }) => content.endsWith(`/deck/${DECK_ID}/`)),
    ).toBe(false);
    expect(
      [...document.head.querySelectorAll("title")]
        .some(({ textContent }) => textContent?.includes("Pokémon TCG Pocket Deck Stats and Matchups")),
    ).toBe(false);
  });

  it("hides relative strength for an unranked recommendation", async () => {
    vi.spyOn(global, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith("best-decks.json") || url.endsWith("best-decks-30d.json")) {
        return jsonResponse([{ ...DECKS_JSON[0], powerScore: null, metaScore: null }]);
      }
      if (url.endsWith("matchup-data.json") || url.endsWith("matchup-data-30d.json")) return jsonResponse(MATCHUP_JSON);
      if (url.endsWith("meta-share.json") || url.endsWith("meta-share-30d.json")) {
        return jsonResponse({ generatedAt: "2026-08-24T00:00:00Z", windowDays: 7, decks: [] });
      }
      return jsonResponse(rawCards);
    });
    renderFinder();

    expect(await screen.findByAltText("Venusaur ex")).toBeInTheDocument();
    expect(screen.queryByText(/^Relative Strength/)).not.toBeInTheDocument();
  });

  it("keeps the empty state's tier-list link inside the Japanese tree", async () => {
    renderFinder("/ja/deck");

    fireEvent.click(await screen.findByRole("button", { name: /Venusaur ex/ }));

    const link = await screen.findByRole("link", { name: "try another deck" });
    expect(link).toHaveAttribute("href", "/ja/tier-list/");
    expect(link.getAttribute("href")).not.toContain("/ja/ja/");
  });

  it("shows the empty state after removing a needed card, and restores on undo", async () => {
    renderFinder();

    const venusaur = await screen.findByRole("button", {
      name: /Venusaur ex/,
    });

    // Removing one of its two copies makes the only deck unaffordable.
    fireEvent.click(venusaur);

    expect(await screen.findByText(String.raw`¯\_(ツ)_/¯`)).toBeInTheDocument();

    const undo = await screen.findByRole("button", { name: "Undo" });
    expect(undo).toBeEnabled();

    fireEvent.click(undo);

    expect(await screen.findByAltText("Venusaur ex")).toBeInTheDocument();
    expect(screen.queryByText(String.raw`¯\_(ツ)_/¯`)).not.toBeInTheDocument();
  });

  it("gates guests behind sign-in instead of the finder UI", async () => {
    finderAuth.value = { user: null, loading: false, signInWithGoogle: vi.fn() };
    try {
      vi.mocked(globalThis.fetch).mockClear();
      renderFinder();
      expect(await screen.findByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
      expect(screen.queryByAltText("Venusaur ex")).not.toBeInTheDocument();
      expect(vi.mocked(globalThis.fetch).mock.calls.some(([input]) => String(input).includes("matchup-data"))).toBe(false);
      fireEvent.click(screen.getByRole("button", { name: "Sign in with Google" }));
      expect(finderAuth.value.signInWithGoogle).toHaveBeenCalledOnce();
    } finally {
      finderAuth.value = { user: { uid: "u1" }, loading: false, signInWithGoogle: vi.fn() };
    }
  });

  it("shows no sign-in gate while auth is loading", async () => {
    finderAuth.value = { user: null, loading: true, signInWithGoogle: vi.fn() };
    try {
      renderFinder();
      expect(await screen.findByTestId("deck-page-skeleton")).toBeInTheDocument();
      expect(screen.queryByTestId("deck-skeleton-hero")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Sign in with Google" })).not.toBeInTheDocument();
    } finally {
      finderAuth.value = { user: { uid: "u1" }, loading: false, signInWithGoogle: vi.fn() };
    }
  });

  it("lets a signed-in free account use the finder", async () => {
    finderAuth.value = { user: { uid: "u1" }, loading: false, signInWithGoogle: vi.fn() };
    renderFinder();
    expect(await screen.findByAltText("Venusaur ex")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in with Google" })).not.toBeInTheDocument();
  });
});
