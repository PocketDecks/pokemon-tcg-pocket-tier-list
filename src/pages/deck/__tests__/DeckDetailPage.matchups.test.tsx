import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { isInaccessible } from "@testing-library/dom";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import DeckDetailPage from "../DeckDetailPage";
import { DecksProvider } from "../../../contexts/DecksContext";
import MissingContextProvider from "../../../components/MissingContext";
import i18n from "../../../i18n";
import { ContentReadyProvider } from "../../../ads/ContentReadyContext";
import FilterContextProvider from "../../../components/FilterContext";
import { UIProvider } from "../../../contexts/UIContext";
import { isHtmlElement } from "../../../components/dom-guards";
import { MetaWindowProvider } from "../../../contexts/MetaWindowContext";
import rawCards from "../../../app/__fixtures__/cards.json";
import { PilotGuideProvider } from "../../../app/pilot-guide-store";
import type { PilotGuideRecord } from "../../../app/pilot-guide-contract";

const tileOf = (image: HTMLElement) => {
      let node: HTMLElement | null = image;
      while (node && !/\d+%/.test(node.textContent || "")) node = node.parentElement;
      if (!node) throw new Error("no matchup tile found for opponent");
      return node;
    };
const premium = vi.hoisted(() => ({
  isPremium: false as boolean | null,
  loadPremiumArtefact: vi.fn(),
}));

vi.mock("../../../ads/AdInContent", () => ({ __esModule: true, default: () => null }));

vi.mock("../../../app/use-is-premium", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../app/use-is-premium")>();
  return { ...actual, useAccountState: () => "supporter", default: () => premium.isPremium };
});

vi.mock("../../../contexts/AuthContext", () => ({
  __esModule: true,
  useAuth: () => ({ user: null, signOut: () => {}, signInWithGoogle: () => {} }),
}));

vi.mock("../../../app/use-expansions", () => ({ __esModule: true, default: () => [] }));

vi.mock("../../../app/premium-data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../app/premium-data")>();
  return { ...actual, loadPremiumArtefact: premium.loadPremiumArtefact };
});

const names = Array.from({ length: 12 }, (_, index) => `venusaur-a1-004&pikachu-a1-0${10 + index}`);
const FREE_DECK = names[0];
const OTHER_DECK = names[10];

const decks = names.map((name, index) => ({
  name,
  lists: [{ cards: ["2:a1-004", "1:a1-219"], score: 10, strength: 5 }],
  percentOfGames: 50 - index,
  popularity: 100 - index,
  expectedWinRate: 0.5,
  fieldCoverage: 1,
  powerScore: 100 - index,
  freqScore: 50,
  metaScore: 50,
}));

const rowsFor = (index: number) => [
  { name: names[(index + 1) % 12], winRate: 0.7, totalGames: 37 },
  { name: names[(index + 2) % 12], winRate: 0.3, totalGames: 62 },
  { name: "Total", winRate: 0.55, totalGames: 400 },
];

const matchups = Object.fromEntries(names.map((name, index) => [name, rowsFor(index)]));

const jsonResponse = (body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body)));

const renderDetailPage = (deck: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <UIProvider>
        <MissingContextProvider>
          <FilterContextProvider>
            <DecksProvider>
              <ContentReadyProvider>
                <MemoryRouter initialEntries={[`/deck/${deck}`]}>
                  <Routes>
                    <Route path="/deck/:deckId" element={<DeckDetailPage />} />
                  </Routes>
                </MemoryRouter>
              </ContentReadyProvider>
            </DecksProvider>
          </FilterContextProvider>
        </MissingContextProvider>
      </UIProvider>
    </QueryClientProvider>
  );

const approvedEnGuide = (): PilotGuideRecord => ({
  deckId: FREE_DECK,
  locale: "en",
  approved: true,
  reviewer: "project owner",
  reviewedAt: "2026-11-30",
  window: "20d",
  dataVersion: "bed50f687105a416",
  gamePlan: [{ text: "Page-level cited plan", source: "gameplay v5.5.2" }],
  substitutions: [{
    sourceCards: [
      { id: "a1-004", count: 2 }, { id: "a1-219", count: 1 }, { id: "a1-010", count: 2 },
      { id: "a1-011", count: 2 }, { id: "a1-012", count: 2 }, { id: "a1-013", count: 2 },
      { id: "a1-014", count: 2 }, { id: "a1-015", count: 2 }, { id: "a1-016", count: 2 },
      { id: "a1-017", count: 2 }, { id: "a1-018", count: 1 },
    ],
    addCardId: "a1-219", addCount: 1, removeCardId: "a1-018", removeCount: 1,
    source: "official deck-building guide",
  }],
  matchupNotes: [{ text: "Observed rate", source: "matchup-data.json" }],
});

describe("DeckDetailPage matchups", () => {
  beforeAll(async () => {
    await i18n.init();
    await i18n.changeLanguage("en");
    await i18n.loadNamespaces("translation");
  });

  beforeEach(() => {
    premium.isPremium = false;
    premium.loadPremiumArtefact.mockImplementation(async (name: string) => {
      if (name.startsWith("best-decks")) return decks;
      if (name.startsWith("matchup-data")) return matchups;
      return { generatedAt: "x", windowDays: 20, decks: [] };
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(global, "fetch").mockImplementation((input) => {
      const file = String(input).split("?")[0].split("/").pop() ?? "";
      if (file.startsWith("best-decks")) return jsonResponse(decks);
      if (file.startsWith("matchup-data")) return jsonResponse(matchups);
      if (file.startsWith("meta-share")) {
        return jsonResponse({ generatedAt: "x", windowDays: 20, decks: [] });
      }
      return jsonResponse(rawCards);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("renders a published pilot guide inside the real deck page", async () => {
    await i18n.changeLanguage("en");
    const guide = approvedEnGuide();
    const records = {
      [`${FREE_DECK}::en`]: guide,
      ["venusaur-a1-004&pikachu-a1-010::en"]: guide,
      ["venusaur-a1-004&beedrill-a1-030::en"]: guide,
    };
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PilotGuideProvider records={records}>
          <UIProvider><MissingContextProvider><FilterContextProvider><DecksProvider><ContentReadyProvider>
            <MemoryRouter initialEntries={[`/deck/${FREE_DECK}`]}>
              <Routes><Route path="/deck/:deckId" element={<DeckDetailPage />} /></Routes>
            </MemoryRouter>
          </ContentReadyProvider></DecksProvider></FilterContextProvider></MissingContextProvider></UIProvider>
        </PilotGuideProvider>
      </QueryClientProvider>
    );
    expect(await screen.findByTestId("pilot-guide")).toBeTruthy();
    expect(screen.getByTestId("pilot-guide-gameplan").textContent).toContain("Page-level cited plan");
    expect(screen.getByTestId("pilot-guide-gameplan").textContent).toContain("Page-level cited plan");
    expect(screen.getByTestId("pilot-guide-gameplan").textContent).toContain("Page-level cited plan");
  });

  it("links the deck page to the comparison view with the deck preselected", async () => {
    renderDetailPage(FREE_DECK);

    const link = await screen.findByRole("link", { name: "Compare this deck" });
    expect(link).toHaveAttribute("href", "/compare/?a=venusaur-a1-004%26pikachu-a1-010");
  });

  it("carries a non-default window into the comparison link", async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <UIProvider>
          <MissingContextProvider>
            <FilterContextProvider>
              <MetaWindowProvider initialWindow="10d">
                <DecksProvider>
                  <ContentReadyProvider>
                    <MemoryRouter initialEntries={[`/deck/${FREE_DECK}`]}>
                      <Routes>
                        <Route path="/deck/:deckId" element={<DeckDetailPage />} />
                      </Routes>
                    </MemoryRouter>
                  </ContentReadyProvider>
                </DecksProvider>
              </MetaWindowProvider>
            </FilterContextProvider>
          </MissingContextProvider>
        </UIProvider>
      </QueryClientProvider>
    );

    const link = await screen.findByRole("link", { name: "Compare this deck" });
    expect(link).toHaveAttribute(
      "href",
      "/compare/?a=venusaur-a1-004%26pikachu-a1-010&window=10d"
    );
  });

  it("gives each visible game count a translated description without a numeric aria-label", async () => {
    renderDetailPage(FREE_DECK);

    await screen.findByAltText("Venusaur ex / Oddish");
    const descriptions = [
      ...screen.getAllByText("37 games"),
      ...screen.getAllByText("62 games"),
    ];
    expect(descriptions.length).toBeGreaterThanOrEqual(2);
    for (const description of descriptions) {
      expect(isInaccessible(description)).toBe(false);
    }
    const visibleCounts = [...document.querySelectorAll("[aria-hidden='true']")].filter(
      (node): node is HTMLElement =>
        isHtmlElement(node) && /^\(\d+\)$/.test(node.textContent || "")
    );
    expect(visibleCounts.length).toBeGreaterThanOrEqual(2);
    for (const count of visibleCounts) {
      expect(count).toBeVisible();
      expect(isInaccessible(count)).toBe(true);
    }
    const numericLabels = [...document.querySelectorAll("[aria-label]")].filter((node) =>
      /^\d+$/.test(node.getAttribute("aria-label") || "")
    );
    expect(numericLabels).toHaveLength(0);
  });

  it("associates each captured game count with its opponent and rate", async () => {
    renderDetailPage(FREE_DECK);

    const strongImage = await screen.findByAltText("Venusaur ex / Oddish");
    const weakImage = await screen.findByAltText("Venusaur ex / Gloom");
    const strong = tileOf(strongImage);
    const weak = tileOf(weakImage);

    expect(strong).not.toBe(weak);
    expect(strong.textContent).toContain("70%");
    expect(strong.textContent).toContain("(37)");
    expect(strong.textContent).not.toContain("(62)");
    expect(weak.textContent).toContain("30%");
    expect(weak.textContent).toContain("(62)");
    expect(weak.textContent).not.toContain("(37)");
  });

  it("shows a free viewer the strong and weak matchups of the best-ranked deck", async () => {
    renderDetailPage(FREE_DECK);

    expect(await screen.findByText("Strong Against")).toBeInTheDocument();
    expect(await screen.findByText("70%")).toBeInTheDocument();
    expect(screen.getByText("30%")).toBeInTheDocument();
  });

  it("shows a free viewer the matchups of a deck outside the top ten", async () => {
    renderDetailPage(OTHER_DECK);

    expect(await screen.findByText("Strong Against")).toBeInTheDocument();
    expect(await screen.findByText("70%")).toBeInTheDocument();
    expect(screen.getByText("30%")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Become a Supporter!" })).not.toBeInTheDocument();
  });

  it("reads a premium viewer's matchups from the public file too", async () => {
    premium.isPremium = true;
    renderDetailPage(OTHER_DECK);

    expect(await screen.findByText("70%")).toBeInTheDocument();
    expect(screen.getByText("30%")).toBeInTheDocument();
    expect(premium.loadPremiumArtefact).not.toHaveBeenCalledWith("matchup-data-20d");
  });

  it("shows the matchups while premium is unknown", async () => {
    premium.isPremium = null;
    renderDetailPage(OTHER_DECK);

    expect(await screen.findByText("70%")).toBeInTheDocument();
  });

  it("uses the fixed-matchup secondary size hint beside the fixed-size container", async () => {
    renderDetailPage(FREE_DECK);

    await screen.findByText("70%");
    const matchupImages = [...document.querySelectorAll("img")].filter((image) =>
      (image.getAttribute("srcset") || "").includes("96w")
    );
    const hinted = matchupImages.filter(
      (image) => image.getAttribute("sizes") === "(max-width: 900px) 64px, 96px"
    );

    expect(hinted.length).toBeGreaterThanOrEqual(2);
  });

  it("no longer blurs any matchup list", async () => {
    renderDetailPage(FREE_DECK);

    const label = await screen.findByText("70%");
    let node: HTMLElement | null = label;
    while (node) {
      expect(getComputedStyle(node).filter).not.toContain("blur");
      node = node.parentElement;
    }
    const css = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .map((rule) => rule.cssText)
      .join("\n");
    expect(css).not.toContain("blur(");
  });
});
