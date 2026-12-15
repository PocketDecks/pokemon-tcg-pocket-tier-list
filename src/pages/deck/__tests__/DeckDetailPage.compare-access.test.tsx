import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import DeckDetailPage from "../DeckDetailPage";
import { DecksProvider } from "../../../contexts/DecksContext";
import { MetaWindowProvider } from "../../../contexts/MetaWindowContext";
import MissingContextProvider from "../../../components/MissingContext";
import i18n from "../../../i18n";
import { ContentReadyProvider } from "../../../ads/ContentReadyContext";
import { UIProvider } from "../../../contexts/UIContext";
import rawCards from "../../../app/__fixtures__/cards.json";

const premiumState = vi.hoisted(() => ({ value: false as boolean | null }));

vi.mock("../../../ads/AdInContent", () => ({ __esModule: true, default: () => null }));

vi.mock("../../../app/use-is-premium", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../app/use-is-premium")>();
  return { ...actual, useAccountState: () => "supporter", default: () => premiumState.value };
});

vi.mock("../../../contexts/AuthContext", () => ({
  __esModule: true,
  useAuth: () => ({ user: null, signOut: () => {}, signInWithGoogle: () => {} }),
}));

vi.mock("../../../app/use-expansions", () => ({ __esModule: true, default: () => [] }));

vi.mock("../../../data/premium-deck-slugs.json", () => ({
  __esModule: true,
  default: {
    "venusaur-a1-004&bulbasaur-a1-001": ["10d", "all"],
  },
}));

const GOOD_DECK = "venusaur-a1-004&bulbasaur-a1-001";
const OTHER_DECK = "charmander-b2b-007&charmeleon-b2b-008";

const decks = [
  {
    name: GOOD_DECK,
    lists: [{ cards: ["2:a1-004", "1:a1-219"], score: 10, strength: 5 }],
    percentOfGames: 50,
    popularity: 100,
    powerScore: null,
    freqScore: 50,
    metaScore: null,
  },
  {
    name: OTHER_DECK,
    lists: [{ cards: ["2:b2b-007", "1:b2b-008"], score: 9, strength: 4 }],
    percentOfGames: 40,
    popularity: 80,
    powerScore: null,
    freqScore: 40,
    metaScore: null,
  },
];

const jsonResponse = (body: unknown) =>
  Promise.resolve({ ok: true, json: () => Promise.resolve(body) } as unknown as Response);

const PathProbe = () => <p data-testid="path">{useLocation().pathname}</p>;

const renderDetailPage = (deckId: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <UIProvider>
        <MissingContextProvider>
          <MetaWindowProvider initialWindow="30d">
            <DecksProvider>
              <ContentReadyProvider>
                <MemoryRouter initialEntries={[`/deck/${deckId}`]}>
                  <Routes>
                    <Route
                      path="/deck/:deckId"
                      element={
                        <>
                          <DeckDetailPage />
                          <PathProbe />
                        </>
                      }
                    />
                    <Route path="/compare" element={<PathProbe />} />
                  </Routes>
                </MemoryRouter>
              </ContentReadyProvider>
            </DecksProvider>
          </MetaWindowProvider>
        </MissingContextProvider>
      </UIProvider>
    </QueryClientProvider>
  );

describe("DeckDetailPage compare access", () => {
  beforeAll(async () => {
    await i18n.init();
    await i18n.changeLanguage("en");
    await i18n.loadNamespaces("translation");
  });

  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(global, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (/best-decks.*\.json$/.test(url)) return jsonResponse(decks);
      if (/matchup-data.*\.json$/.test(url)) return jsonResponse({});
      if (/meta-share.*\.json$/.test(url)) {
        return jsonResponse({ generatedAt: "2026-08-24T00:00:00Z", windowDays: 20, decks: [] });
      }
      return jsonResponse(rawCards);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    premiumState.value = false;
  });

  it("shows a disabled compare control with an accessible explanation when the visitor lacks access", async () => {
    premiumState.value = false;
    renderDetailPage(GOOD_DECK);

    const control = await screen.findByRole("button", { name: "Compare this deck" });
    expect(control).toBeDisabled();
    const hint = screen.getByRole("note");
    expect(hint).toHaveTextContent("Supporters only: comparing this deck needs Supporter access.");
    expect(control).toHaveAttribute("aria-describedby", "compare-supporter-hint");
    fireEvent.click(control);
    expect(screen.getByTestId("path")).toHaveTextContent(`/deck/${GOOD_DECK}`);
    expect(screen.queryByRole("link", { name: "Compare this deck" })).toBeNull();
  });

  it("keeps a working compare link for an eligible deck with no premium windows", async () => {
    premiumState.value = false;
    renderDetailPage(OTHER_DECK);

    const link = await screen.findByRole("link", { name: "Compare this deck" });
    expect(link).toHaveAttribute("href", expect.stringContaining("/compare"));
    fireEvent.click(link);
    expect(screen.getByTestId("path")).toHaveTextContent("/compare");
  });

  it("keeps a working compare link for a supporter on a premium-only deck", async () => {
    premiumState.value = true;
    renderDetailPage(GOOD_DECK);

    const link = await screen.findByRole("link", { name: "Compare this deck" });
    expect(link).toHaveAttribute("href", expect.stringContaining("/compare"));
    fireEvent.click(link);
    expect(screen.getByTestId("path")).toHaveTextContent("/compare");
  });
});
