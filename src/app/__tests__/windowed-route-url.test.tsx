import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeAll, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { ContentReadyProvider } from "../../ads/ContentReadyContext";
import { MetaWindowProvider } from "../../contexts/MetaWindowContext";
import CardsListPage from "../../pages/cards-list/CardsListPage";
import ExpansionListPage from "../../pages/expansion-list/ExpansionListPage";
import ExpansionPage from "../../pages/expansion-list/ExpansionPage";
import LandingPage from "../../pages/landing/LandingPage";

vi.mock("../../app/use-cards", () => ({
  __esModule: true,
  default: () => ({
    cards: [{ id: "c1-001", name: "Test Card", score: 1, image: null, set: "c1", count: 1, popularity: 1 }],
    error: null,
    retry: vi.fn(),
  }),
}));

vi.mock("../../app/use-decks", () => ({
  useDecks: () => ({
    status: "ready",
    decks: [],
    rawDecks: [],
    metaShareBySlug: {},
    isPremium: true,
  }),
}));

vi.mock("../../app/use-expansions", () => ({
  __esModule: true,
  default: () => [
    {
      id: "c1",
      name: "Dual Fusion",
      release_date: "2026-10-29",
      packs: [{ id: "c1-charizard", name: "Charizard", image: null }],
    },
  ],
}));

vi.mock("../../ads/AdInContent", () => ({
  __esModule: true,
  default: () => null,
}));

const LocationSearch = () => <span data-testid="search">{useLocation().search}</span>;

const renderRoute = (
  element: React.ReactNode,
  url: string,
  initialWindow?: "10d" | "20d" | "30d" | "all"
) => {
  window.history.pushState({}, "", url);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ContentReadyProvider>
        <MetaWindowProvider initialWindow={initialWindow}>
          <MemoryRouter initialEntries={[url]}>
            {element}
            <LocationSearch />
          </MemoryRouter>
        </MetaWindowProvider>
      </ContentReadyProvider>
    </QueryClientProvider>
  );
};

beforeAll(async () => {
  await i18n.init();
  await i18n.loadNamespaces("translation");
  await i18n.changeLanguage("en");
});

describe("windowed route URLs", () => {
  it("keeps the selected window and a visible toggle on the cards list", () => {
    renderRoute(<CardsListPage />, "/cards-list/?window=20d");

    expect(screen.getByTestId("search")).toHaveTextContent("?window=20d");
    expect(screen.getByRole("group", { name: "Time window" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "20d" })).toHaveAttribute("aria-pressed", "true");
  });

  it("writes a non-default window into the cards list URL", () => {
    renderRoute(<CardsListPage />, "/cards-list/", "10d");

    expect(screen.getByTestId("search")).toHaveTextContent("?window=10d");
    expect(screen.getByRole("button", { name: "10d" })).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps the view query alongside the window on the expansion list", () => {
    renderRoute(<ExpansionListPage />, "/expansion-list/?view=packs&window=20d", "20d");

    expect(screen.getByTestId("search")).toHaveTextContent("view=packs");
    expect(screen.getByTestId("search")).toHaveTextContent("window=20d");
    expect(screen.getByRole("group", { name: "Time window" })).toBeInTheDocument();
  });

  it("keeps the pack query alongside the window on an expansion page", () => {
    renderRoute(
      <Routes>
        <Route path="/expansion-list/:expansionId" element={<ExpansionPage />} />
      </Routes>,
      "/expansion-list/c1?pack=mewtwo&window=20d",
      "20d"
    );

    expect(screen.getByTestId("search")).toHaveTextContent("pack=mewtwo");
    expect(screen.getByTestId("search")).toHaveTextContent("window=20d");
    expect(screen.getByRole("group", { name: "Time window" })).toBeInTheDocument();
  });

  it("syncs a non-default window on the landing page", () => {
    renderRoute(<LandingPage />, "/?window=20d", "20d");

    expect(screen.getByTestId("search")).toHaveTextContent("?window=20d");
  });

  it("removes the window parameter when the default window is selected", () => {
    renderRoute(<CardsListPage />, "/cards-list/?window=20d", "30d");

    expect(screen.getByTestId("search").textContent).toBe("");
  });
});
