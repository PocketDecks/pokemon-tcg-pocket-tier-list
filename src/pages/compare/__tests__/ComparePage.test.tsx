import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import ComparePage from "../ComparePage";
import { useMarkContentReady } from "../../../ads/ContentReadyContext";
import type { CardType } from "../../../app/cards-api";
import type { PipelineMatchupData } from "../../../types/pipeline-data";
import { queryClient } from "../../../app/query-client";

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

const card = (id: string, name: string): CardType => ({
  id,
  name,
  rarity: "Common",
  pack: "A1",
  type: "Basic",
  supertype: "Pokemon",
  health: 60,
  stage: "Basic",
  image: `https://raw.githubusercontent.com/example/cards/${id}.webp`,
  ex: false,
  set: "A1",
  deckBuilderNr: 1,
});

const altaria = card("b1-184", "Altaria");
const espeon = card("b3a-020", "Espeon");
const charizard = card("b1a-014", "Charizard ex");
const potion = card("a1-219", "Potion");
const sabrina = card("a1-225", "Sabrina");

const deck = (id: string, name: string, primary: CardType, secondary: CardType, cards: CardType[], powerScore: number) => ({
  id,
  name,
  lists: [{ cards, score: powerScore, strength: powerScore, energyIds: [], deckCode: null }],
  bestList: { cards, score: powerScore, strength: powerScore, energyIds: [], deckCode: null },
  score: powerScore,
  strength: powerScore,
  expectedWinRate: 0.5,
  fieldCoverage: 0.9,
  powerScore,
  freqScore: 1,
  metaScore: powerScore,
  popularity: powerScore,
  percentOfGames: 0.1,
  iconPrimary: primary,
  iconSecondary: secondary,
});

const altariaDeck = deck("altaria-espeon", "altaria-b1-184&espeon-b3a-020", altaria, espeon, [altaria, altaria, espeon, potion], 90);
const charizardDeck = deck(
  "charizard-pidgeot",
  "charizard-b1a-014&pidgeot-a1-001",
  charizard,
  card("a1-001", "Pidgeot"),
  [charizard, charizard, sabrina, potion],
  80
);
const thirdDeck = deck("third-deck", "third-b1-100&fourth-b1-101", card("b1-100", "Third"), card("b1-101", "Fourth"), [potion], 70);

const rawDeck = (name: string, cards: string[], powerScore: number) => ({
  name,
  lists: [{ cards, score: powerScore, strength: powerScore }],
  percentOfGames: 0.1,
  popularity: powerScore,
  expectedWinRate: 0.5,
  fieldCoverage: 1,
  powerScore,
  freqScore: 1,
  metaScore: powerScore,
});

const HIDDEN_DECK_ID = "venusaur-a1-004&pikachu-a1-010";
const RAW_DECKS = [rawDeck(HIDDEN_DECK_ID, ["2:a1-004", "2:a1-010"], 60)];

interface MetaShares {
  [slug: string]: { share: number };
}

const state = vi.hoisted(() => ({
  decks: [] as unknown[],
  rawDecks: [] as unknown[],
  status: "ready" as "ready" | "loading" | "error",
  error: new Error("boom"),
  matchupsByName: null as PipelineMatchupData | null,
  shares: {
    "altaria-espeon": { share: 0.2 },
    "charizard-pidgeot": { share: 0.1 },
    "suicune-a4a-020&baxcalibur-b2a-036": { share: 0.08 },
    "miraidon-a2-040&magnezone-a2-050": { share: 0.06 },
    "entei-ex-a4a-010&charizard-c1-018": { share: 0.04 },
  } as MetaShares,
  matchupsLoading: false,
  matchupsError: null as Error | null,
  isPremium: false as boolean | null,
}));

vi.mock("../../../app/use-is-premium", () => ({
  
  useAccountState: () => "guest",
  windowAllowedForAccount: (_a: string, w: string) => w === "30d",
default: () => state.isPremium,
}));

vi.mock("../../../app/premium-deck-slugs", () => ({
  premiumWindowsForSlug: (slug: string) =>
    slug === "venusaur-a1-004&pikachu-a1-010" ? ["30d"] : [],
}));

vi.mock("../../../app/use-decks", () => ({
  useDecks: () => ({
    decks: state.status === "ready" ? state.decks : null,
    rawDecks: state.status === "ready" ? state.rawDecks : null,
    metaShareBySlug: state.shares,
    status: state.status,
    error: state.error,
    scoreBaseline: null,
  }),
  useMatchups: () => ({
    matchupsByName: state.matchupsByName,
    loading: state.matchupsLoading,
    error: state.matchupsError,
  }),
}));

vi.mock("../../../ads/ContentReadyContext", () => ({ useMarkContentReady: vi.fn() }));

vi.mock("../../../app/use-theme", () => ({ useTheme: () => ({ theme: "dark", toggle: vi.fn() }) }));

vi.mock("../MatchupRadar", () => ({
  default: ({
    points,
    nameA,
    nameB,
  }: {
    points: { label: string; a: number; b: number }[];
    nameA: string;
    nameB: string;
  }) => (
    <div role="img" aria-label={`${nameA} vs ${nameB}`} data-points={points.length}>
      {points.map((point) => (
        <span key={point.label}>{`${point.label} ${point.a}/${point.b}`}</span>
      ))}
    </div>
  ),
}));

const LocationProbe = () => {
  const location = useLocation();
  return <span data-testid="location">{location.search}</span>;
};

const renderPage = (entry = "/compare") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <ComparePage />
      <LocationProbe />
    </MemoryRouter>
  );

describe("ComparePage", () => {
  beforeAll(async () => {
    await i18nReady;
  });

  beforeEach(() => {
    state.decks = [altariaDeck, charizardDeck, thirdDeck];
    state.rawDecks = RAW_DECKS;
    state.status = "ready";
    state.matchupsByName = null;
    state.matchupsLoading = false;
    state.matchupsError = null;
    state.isPremium = false;
  });

  it("compares the two highest ranked decks by default", () => {
    renderPage();

    expect(screen.getAllByText("Altaria / Espeon").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Charizard ex / Pidgeot").length).toBeGreaterThan(0);
    expect(screen.getByRole("rowheader", { name: "Rank" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "90.0" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "20.0%" })).toBeInTheDocument();
  });

  it("announces a decks load failure and retries the decks query", () => {
    state.status = "error";
    const refetch = vi.spyOn(queryClient, "refetchQueries").mockImplementation(async () => undefined);
    try {
      renderPage();

      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent("Error loading data: boom");
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      expect(refetch).toHaveBeenCalledTimes(1);
      expect(refetch).toHaveBeenCalledWith(expect.objectContaining({
        queryKey: expect.arrayContaining(["decks"]),
      }));
    } finally {
      refetch.mockRestore();
    }
  });

  it("shows the cards each deck runs alone and the copies they share", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "Only in Altaria / Espeon" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Only in Charizard ex / Pidgeot" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "In both decks" })).toBeInTheDocument();

    const onlyA = screen.getByRole("heading", { name: "Only in Altaria / Espeon" }).parentElement;
    const onlyB = screen.getByRole("heading", { name: "Only in Charizard ex / Pidgeot" }).parentElement;
    const shared = screen.getByRole("heading", { name: "In both decks" }).parentElement;
    expect(onlyA).not.toBeNull();
    expect(onlyB).not.toBeNull();
    expect(shared).not.toBeNull();

    expect(within(onlyA as HTMLElement).getByText("Altaria")).toBeInTheDocument();
    expect(within(onlyA as HTMLElement).queryByText("Potion")).toBeNull();
    expect(within(onlyB as HTMLElement).getByText("Sabrina")).toBeInTheDocument();
    expect(within(shared as HTMLElement).getByText("Potion")).toBeInTheDocument();
    expect(within(shared as HTMLElement).getByText("1× / 1×")).toBeInTheDocument();
  });

  it("reads the decks named in the query string", () => {
    renderPage("/compare?a=third-deck&b=charizard-pidgeot");

    expect(screen.getAllByText("Third / Fourth").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Charizard ex / Pidgeot").length).toBeGreaterThan(0);
    expect(screen.getByRole("cell", { name: "70.0" })).toBeInTheDocument();
  });

  it("swaps the two decks when the first picker selects the second deck", () => {
    renderPage("/compare?a=altaria-espeon&b=charizard-pidgeot");

    fireEvent.change(screen.getByLabelText("First deck"), { target: { value: "charizard-pidgeot" } });

    expect(screen.getByTestId("location")).toHaveTextContent("a=charizard-pidgeot&b=altaria-espeon");
  });

  it("moves the current deck across when the second picker takes it", () => {
    renderPage("/compare?a=altaria-espeon&b=charizard-pidgeot");

    fireEvent.change(screen.getByLabelText("Second deck"), { target: { value: "altaria-espeon" } });

    expect(screen.getByTestId("location")).toHaveTextContent("a=charizard-pidgeot&b=altaria-espeon");
  });

  it("prints both directed head-to-head rates with their game counts", () => {
    state.matchupsByName = {
      "altaria-b1-184&espeon-b3a-020": [
        { name: "charizard-b1a-014&pidgeot-a1-001", winRate: 0.625, totalGames: 48 },
        { name: "Total", winRate: 0.55, totalGames: 400 },
      ],
      "charizard-b1a-014&pidgeot-a1-001": [
        { name: "altaria-b1-184&espeon-b3a-020", winRate: 0.375, totalGames: 48 },
        { name: "Total", winRate: 0.51, totalGames: 300 },
      ],
    };

    renderPage();

    const section = screen.getByRole("heading", { name: "Head to head" }).parentElement;
    expect(section).not.toBeNull();
    expect(within(section as HTMLElement).getByText("63%")).toBeInTheDocument();
    expect(within(section as HTMLElement).getByText("38%")).toBeInTheDocument();
    expect(within(section as HTMLElement).getAllByText("(48)")).toHaveLength(2);
    expect(within(section as HTMLElement).getAllByText("48 games")).toHaveLength(2);
    expect(screen.getByRole("cell", { name: "55%" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "51%" })).toBeInTheDocument();
  });

  it("prints the matchup table with each opponent's meta share", () => {
    state.matchupsByName = {
      "altaria-b1-184&espeon-b3a-020": [
        { name: "suicune-a4a-020&baxcalibur-b2a-036", winRate: 0.6, totalGames: 40 },
        { name: "miraidon-a2-040&magnezone-a2-050", winRate: 0.5, totalGames: 30 },
        { name: "entei-ex-a4a-010&charizard-c1-018", winRate: 0.45, totalGames: 25 },
        { name: "charizard-b1a-014&pidgeot-a1-001", winRate: 0.5, totalGames: 20 },
        { name: "Total", winRate: 0.55, totalGames: 400 },
      ],
      "charizard-b1a-014&pidgeot-a1-001": [
        { name: "suicune-a4a-020&baxcalibur-b2a-036", winRate: 0.35, totalGames: 60 },
        { name: "miraidon-a2-040&magnezone-a2-050", winRate: 0.55, totalGames: 35 },
        { name: "entei-ex-a4a-010&charizard-c1-018", winRate: 0.5, totalGames: 28 },
        { name: "altaria-b1-184&espeon-b3a-020", winRate: 0.5, totalGames: 20 },
        { name: "Total", winRate: 0.51, totalGames: 300 },
      ],
    };

    renderPage();

    const section = screen.getByRole("heading", { name: "Matchups" }).parentElement;
    expect(section).not.toBeNull();
    const row = within(section as HTMLElement).getByRole("row", { name: /Suicune/ });
    expect(within(row).getByText("8.0%")).toBeInTheDocument();
    expect(within(row).getByText("60%")).toBeInTheDocument();
    expect(within(row).getByText("35%")).toBeInTheDocument();
    expect(within(row).getByText("40 games")).toBeInTheDocument();
    expect(within(row).getByText("60 games")).toBeInTheDocument();
  });

  it("plots both decks' rates for the opponents they share, labelled with the table row numbers", async () => {
    state.matchupsByName = {
      "altaria-b1-184&espeon-b3a-020": [
        { name: "suicune-a4a-020&baxcalibur-b2a-036", winRate: 0.6, totalGames: 40 },
        { name: "miraidon-a2-040&magnezone-a2-050", winRate: 0.5, totalGames: 30 },
        { name: "entei-ex-a4a-010&charizard-c1-018", winRate: 0.45, totalGames: 25 },
        { name: "Total", winRate: 0.55, totalGames: 400 },
      ],
      "charizard-b1a-014&pidgeot-a1-001": [
        { name: "suicune-a4a-020&baxcalibur-b2a-036", winRate: 0.35, totalGames: 60 },
        { name: "miraidon-a2-040&magnezone-a2-050", winRate: 0.55, totalGames: 35 },
        { name: "entei-ex-a4a-010&charizard-c1-018", winRate: 0.5, totalGames: 28 },
        { name: "Total", winRate: 0.51, totalGames: 300 },
      ],
    };

    renderPage();

    const chart = await screen.findByRole("img", {
      name: "Altaria / Espeon vs Charizard ex / Pidgeot",
    });
    expect(chart).toHaveAttribute("data-points", "3");
    expect(chart).toHaveTextContent("1 Suicune 60/35");
    expect(chart).toHaveTextContent("2 Miraidon 50/55");
    expect(chart).toHaveTextContent("3 Entei 45/50");
    expect(screen.getByRole("heading", { name: "Matchups" })).toBeInTheDocument();
  });

  it("keeps the table numbering when a one-sided opponent cannot be plotted", async () => {
    const oneSided = "venusaur-a1-004&pikachu-a1-010";
    state.shares = { ...state.shares, [oneSided]: { share: 0.09 } };
    state.matchupsByName = {
      "altaria-b1-184&espeon-b3a-020": [
        { name: "miraidon-a2-040&magnezone-a2-050", winRate: 0.5, totalGames: 30 },
        { name: "suicune-a4a-020&baxcalibur-b2a-036", winRate: 0.6, totalGames: 40 },
        { name: "entei-ex-a4a-010&charizard-c1-018", winRate: 0.45, totalGames: 25 },
        { name: oneSided, winRate: 0.7, totalGames: 12 },
      ],
      "charizard-b1a-014&pidgeot-a1-001": [
        { name: "suicune-a4a-020&baxcalibur-b2a-036", winRate: 0.35, totalGames: 60 },
        { name: "miraidon-a2-040&magnezone-a2-050", winRate: 0.55, totalGames: 35 },
        { name: "entei-ex-a4a-010&charizard-c1-018", winRate: 0.5, totalGames: 28 },
      ],
    };

    renderPage();

    const chart = await screen.findByRole("img", {
      name: "Altaria / Espeon vs Charizard ex / Pidgeot",
    });
    expect(chart).toHaveAttribute("data-points", "3");
    expect(chart).toHaveTextContent("2 Suicune 60/35");
    expect(chart).toHaveTextContent("3 Miraidon 50/55");
    expect(chart).toHaveTextContent("4 Entei 45/50");
    const firstMatchupRow = chart.closest("section")?.querySelectorAll("tbody tr")[0];
    expect(firstMatchupRow?.textContent).toContain("Venusaur");
  });

  it("says when the window holds no games between the two decks", () => {
    state.matchupsByName = {
      "altaria-b1-184&espeon-b3a-020": [{ name: "Total", winRate: 0.55, totalGames: 400 }],
    };

    renderPage();

    expect(
      screen.getAllByText("No games between these decks are recorded in this window.").length
    ).toBeGreaterThan(0);
  });

  it("keeps a preselected deck that the tier-list filters hide", () => {
    state.isPremium = true;
    state.decks = [altariaDeck, charizardDeck];

    renderPage(`/compare?a=${encodeURIComponent(HIDDEN_DECK_ID)}&b=charizard-pidgeot`);

    expect(screen.getByLabelText("First deck")).toHaveValue(HIDDEN_DECK_ID);
    expect(screen.getAllByText("Charizard ex / Pidgeot").length).toBeGreaterThan(0);
  });

  it("ranks a preselected deck against the whole ranked field", () => {
    state.isPremium = true;
    state.rawDecks = [
      rawDeck("suicune-ex-a4a-020&baxcalibur-b2a-036", ["2:a4a-020"], 95),
      rawDeck(HIDDEN_DECK_ID, ["2:a1-004", "2:a1-010"], 60),
    ];

    renderPage(`/compare?a=${encodeURIComponent(HIDDEN_DECK_ID)}&b=charizard-pidgeot`);

    const row = screen.getByRole("rowheader", { name: "Rank" }).closest("tr");
    expect(within(row as HTMLElement).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "2",
      "n/a",
    ]);
  });

  it("keeps a requested second deck on the second side", () => {
    renderPage("/compare?b=altaria-espeon");

    expect(screen.getByLabelText("First deck")).toHaveValue("charizard-pidgeot");
    expect(screen.getByLabelText("Second deck")).toHaveValue("altaria-espeon");
  });

  it("renders a deck whose primary icon is missing without art", () => {
    state.rawDecks = [rawDeck("missing-zz-001&missing-zz-002", ["2:a1-004"], 60)];

    renderPage("/compare?a=missing-zz-001%26missing-zz-002&b=charizard-pidgeot");

    expect(screen.getByLabelText("First deck")).toHaveValue("missing-zz-001&missing-zz-002");
    expect(screen.getAllByText("Missing Zz 001&Missing Zz 002").length).toBeGreaterThan(0);
  });

  it("skips raw candidates that cannot resolve while filling a default", () => {
    state.isPremium = true;
    state.decks = [];
    state.rawDecks = [
      rawDeck("broken-zz-001&broken-zz-002", ["2:zzz-999"], 99),
      rawDeck(HIDDEN_DECK_ID, ["2:a1-004", "2:a1-010"], 60),
      rawDeck("venusaur-a1-004&beedrill-a1-010", ["2:a1-004", "2:a1-010"], 50),
    ];

    renderPage();

    expect(screen.getByLabelText("First deck")).toHaveValue(HIDDEN_DECK_ID);
    expect(screen.getByLabelText("Second deck")).toHaveValue("venusaur-a1-004&beedrill-a1-010");
  });

  it("marks the route settled when matchups fail so the live app replaces the snapshot", () => {
    state.matchupsError = new Error("offline");

    renderPage();

    expect(vi.mocked(useMarkContentReady)).toHaveBeenLastCalledWith(false, true);
  });

  it("writes both selections when a picker takes a third deck", () => {
    renderPage();

    fireEvent.change(screen.getByLabelText("First deck"), { target: { value: "third-deck" } });

    expect(screen.getByTestId("location")).toHaveTextContent("a=third-deck&b=charizard-pidgeot");
  });

  it("shows a loading notice while the deck data arrives", () => {
    state.status = "loading";

    renderPage();

    expect(screen.getByRole("status")).toHaveTextContent("Loading...");
    expect(screen.queryByText("Two ranked decks are needed to compare.")).toBeNull();
  });

  it("asks for two ranked decks when the list holds only one", () => {
    state.decks = [altariaDeck];
    state.rawDecks = [];

    renderPage();

    expect(screen.getByText("Two ranked decks are needed to compare.")).toBeInTheDocument();
  });

  it("refuses readiness for a payload that carries no usable sample", () => {
    state.matchupsByName = { unused: [] };

    renderPage();

    const section = screen.getByRole("heading", { name: "Head to head" }).parentElement;
    expect(section).toHaveAttribute("data-compare-head-to-head", "empty");
    expect(section).toHaveAttribute("data-compare-samples", "0");
    expect(vi.mocked(useMarkContentReady)).toHaveBeenLastCalledWith(false, true);
  });

  it("keeps a pair valid when they share no games but both played a third deck", () => {
    state.matchupsByName = {
      "altaria-b1-184&espeon-b3a-020": [
        { name: "suicune-a4a-020&baxcalibur-b2a-036", winRate: 0.6, totalGames: 40 },
      ],
      "charizard-b1a-014&pidgeot-a1-001": [
        { name: "suicune-a4a-020&baxcalibur-b2a-036", winRate: 0.35, totalGames: 60 },
      ],
    };

    renderPage();

    const section = screen.getByRole("heading", { name: "Head to head" }).parentElement;
    expect(section).toHaveAttribute("data-compare-head-to-head", "ready");
    expect(section).toHaveAttribute("data-compare-samples", "1");
    expect(
      screen.getAllByText("No games between these decks are recorded in this window.").length
    ).toBeGreaterThan(0);
    expect(vi.mocked(useMarkContentReady)).toHaveBeenLastCalledWith(true, true);
  });

  it("settles the route when one deck is missing and the matchup request is still pending", () => {
    state.decks = [altariaDeck];
    state.rawDecks = [];
    state.matchupsLoading = true;

    renderPage();

    expect(screen.getByText("Two ranked decks are needed to compare.")).toBeInTheDocument();
    expect(vi.mocked(useMarkContentReady)).toHaveBeenLastCalledWith(false, true);
  });

  it("marks the blocks that name a pair so the served head can survive another pair", () => {
    renderPage();

    expect(document.querySelectorAll("[data-compare-pair]")).toHaveLength(5);
    expect(
      screen.getByRole("heading", { name: "Compare decks" }).closest("[data-compare-pair]")
    ).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Matchups" }).closest("[data-compare-pair]")
    ).not.toBeNull();
  });
});

describe("ComparePage matchup population", () => {
  const originalShares = { ...state.shares };
  const opponents = [
    "suicune-a4a-020&baxcalibur-b2a-036",
    "miraidon-a2-040&magnezone-a2-050",
    "entei-ex-a4a-010&charizard-c1-018",
    "raichu-a1-100&zapdos-a1-101",
    "gengar-a1-110&muk-a1-111",
    "snorlax-a1-120&kangaskhan-a1-121",
  ];

  beforeAll(async () => {
    await i18nReady;
  });

  beforeEach(() => {
    state.decks = [altariaDeck, charizardDeck, thirdDeck];
    state.rawDecks = RAW_DECKS;
    state.status = "ready";
    state.matchupsLoading = false;
    state.matchupsError = null;
    state.shares = Object.fromEntries(
      opponents.map((name, index) => [name, { share: 0.1 - index * 0.01 }])
    );
  });

  afterEach(() => {
    state.shares = { ...originalShares };
  });

  it("describes the plotted opponents and names the ring only when it is plotted", async () => {
    state.matchupsByName = {
      "altaria-b1-184&espeon-b3a-020": opponents.slice(0, 4).map((name, index) => ({
        name,
        winRate: 0.5,
        totalGames: 30 + index,
      })),
      "charizard-b1a-014&pidgeot-a1-001": opponents.slice(0, 3).map((name, index) => ({
        name,
        winRate: 0.4,
        totalGames: 40 + index,
      })),
    };

    renderPage();

    const section = screen.getByRole("heading", { name: "Matchups" }).parentElement;
    expect(section?.querySelectorAll("tbody tr")).toHaveLength(6);
    expect(screen.getByText(/Plotted: the 3 heaviest opponents by meta share that both decks have played\./)).toBeInTheDocument();
    const chart = await screen.findByRole("img", {
      name: "Altaria / Espeon vs Charizard ex / Pidgeot",
    });
    expect(chart).toHaveAttribute("data-points", "3");
  });

  it.each([0, 1, 2])("leaves the ring and its sentence out with %i shared opponents", (shared) => {
    state.matchupsByName = {
      "altaria-b1-184&espeon-b3a-020": opponents.slice(0, shared).map((name) => ({
        name,
        winRate: 0.5,
        totalGames: 20,
      })),
      "charizard-b1a-014&pidgeot-a1-001": opponents.slice(0, shared).map((name) => ({
        name,
        winRate: 0.4,
        totalGames: 20,
      })),
    };

    renderPage();

    const section = screen.getByRole("heading", { name: "Matchups" }).parentElement;
    expect(section?.querySelector("[data-points]")).toBeNull();
    expect(screen.queryByText(/heaviest opponents/)).toBeNull();
    expect(section?.querySelectorAll("tbody tr")).toHaveLength(6);
  });

  it("does not resolve a Supporter-only deck for a non-premium receiver", () => {
    state.isPremium = false;
    renderPage(`/compare?a=${encodeURIComponent(HIDDEN_DECK_ID)}&b=charizard-pidgeot`);

    expect(screen.queryByText("Venusaur / Pikachu")).toBeNull();
    expect(screen.queryByRole("cell", { name: "60.0" })).toBeNull();
    expect(screen.getAllByText("Charizard ex / Pidgeot").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Altaria / Espeon").length).toBeGreaterThan(0);
  });

  it("resolves a filtered-out Supporter deck for a premium receiver", () => {
    state.isPremium = true;
    renderPage(`/compare?a=${encodeURIComponent(HIDDEN_DECK_ID)}&b=charizard-pidgeot`);

    expect(screen.getByLabelText("First deck")).toHaveValue(HIDDEN_DECK_ID);
    expect(screen.getByRole("cell", { name: "60.0" })).toBeInTheDocument();
  });
});
