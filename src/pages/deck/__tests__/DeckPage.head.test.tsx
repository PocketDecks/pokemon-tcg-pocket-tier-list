import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { DecksProvider } from "../../../contexts/DecksContext";
import MissingContextProvider from "../../../components/MissingContext";
import FilterContextProvider from "../../../components/FilterContext";
import { UIProvider } from "../../../contexts/UIContext";
import { ContentReadyProvider } from "../../../ads/ContentReadyContext";
import DeckDetailPage from "../DeckDetailPage";
import rawCards from "../../../app/__fixtures__/cards.json";
import i18n from "../../../i18n";

vi.mock("../../../app/use-is-premium", () => ({
  
  useAccountState: () => "guest",
  windowAllowedForAccount: (_a: string, w: string) => w === "30d",
__esModule: true,
  default: () => true,
}));

vi.mock("../../../app/use-expansions", () => ({
  __esModule: true,
  default: () => [],
}));

// The ad slot is irrelevant to head-tag output, so stub it.
vi.mock("../../../ads/AdInContent", () => ({
  __esModule: true,
  default: () => null,
}));

// UserAccount pulls in Firebase auth; irrelevant to Helmet output, so stub it.
vi.mock("../../../components/UserAccount", () => ({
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
    powerScore: 80,
    freqScore: 50,
    metaScore: 65,
  },
];
const MATCHUP_JSON = { [DECK_ID]: [] };

const jsonResponse = (body: unknown) =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve(body),
  } as unknown as Response);

const metaContent = (selector: string, match?: string): string | null => {
  const nodes = Array.from(document.head.querySelectorAll(selector));
  const node = match
    ? nodes.find((n) => n.getAttribute("content")?.includes(match))
    : nodes.at(-1);
  return node?.getAttribute("content") ?? null;
};

describe("DeckPage head tags", () => {
  beforeAll(async () => {
    await i18n.init();
    await i18n.changeLanguage("en");
  });

  beforeEach(() => {
    vi.spyOn(global, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith("best-decks.json")) return jsonResponse(DECKS_JSON);
      if (url.endsWith("matchup-data.json")) return jsonResponse(MATCHUP_JSON);
      if (url.endsWith("meta-share.json")) {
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

  it("sets a per-deck title and OG tags from the friendly card names", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
          <UIProvider>
            <MissingContextProvider>
              <FilterContextProvider>
                <ContentReadyProvider>
                  <DecksProvider>
                    <MemoryRouter initialEntries={[`/deck/${DECK_ID}`]}>
                      <Routes>
                        <Route path="/deck/:deckId" element={<DeckDetailPage />} />
                      </Routes>
                    </MemoryRouter>
                  </DecksProvider>
                </ContentReadyProvider>
              </FilterContextProvider>
            </MissingContextProvider>
          </UIProvider>
        </QueryClientProvider>
    );

    await waitFor(() => expect(document.title).toContain("Venusaur & Bulbasaur"));

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Venusaur ex / Bulbasaur" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Deck Code and QR Code" })).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /back to the tier list/i })).toHaveAttribute(
      "href",
      "/tier-list/"
    );

    expect(document.title).not.toContain("a1-004");

    expect(metaContent('meta[property="og:title"]')).toBe(
      "Venusaur & Bulbasaur | Pokémon TCG Pocket Deck Stats and Matchups"
    );
    expect(metaContent('meta[property="og:url"]')).toBe(
      `https://pocketdecks.top/deck/${DECK_ID}/`
    );
    expect(metaContent('meta[property="og:image"]')).toBe(
      `https://pocketdecks.top/og/deck/${DECK_ID}.png`
    );
    expect(metaContent('meta[name="description"]', "Venusaur & Bulbasaur")).toContain("Venusaur & Bulbasaur");
  });
});
