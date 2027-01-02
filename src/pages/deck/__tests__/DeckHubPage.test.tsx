import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import i18n from "../../../i18n";
import type { PipelineMatchupData } from "../../../types/pipeline-data";
import { EntitlementContext } from "../../../contexts/entitlement-state";
import { AuthContext } from "../../../contexts/AuthContext";
import DeckHubPage from "../DeckHubPage";
import { testUser } from "../../../test-utils/auth";

const variantRows = () => {
      const heading = screen.getByText("Variant history");
      const section = heading.closest("section") ?? document;
      return Array.from(section.querySelectorAll("li"));
    };
const rare = (): string => "1:b2-145";
interface DecksStateValue {
  decks: unknown[] | null;
  rawDecks?: unknown[] | null;
  currentDeckIds?: readonly string[] | null;
  metaShareBySlug: object | null;
  metaShareUnavailable?: boolean;
  status: "ready" | "loading" | "error";
  error?: Error;
}

const decksState = vi.hoisted(() => ({
  value: { decks: [], rawDecks: [], currentDeckIds: [], metaShareBySlug: {}, status: "ready" } as DecksStateValue,
}));

const matchupsState = vi.hoisted(() => ({
  value: { matchupsByName: null as PipelineMatchupData | null, loading: false, error: null as Error | null },
}));

const readiness = vi.hoisted(() => ({ markContentReady: vi.fn() }));

vi.mock("../../../app/use-decks", () => ({
  useDecks: () => decksState.value,
  useMatchups: () => matchupsState.value,
}));

vi.mock("../../../app/use-theme", () => ({ useTheme: () => ({ theme: "dark", toggle: () => {} }) }));

vi.mock("../../../app/use-meta-window", () => ({
  useMetaWindow: () => ({ window: "30d" as const, setWindow: () => {} }),
}));

vi.mock("../../../ads/ContentReadyContext", () => ({
  useMarkContentReady: (ready: boolean) => {
    readiness.markContentReady(ready);
  },
}));

vi.mock("../../not-found/NotFoundPage", () => ({
  __esModule: true,
  default: () => <p>not found page</p>,
}));

const GRENINJA = "mega-greninja-ex-c1-042&greninja-ex-b1-073";
const VENUSAUR = "venusaur-ex-a1-004&bulbasaur-a1-001";

const GRENINJA_HUB = {
  hub: "mega-greninja-ex",
  name: "Mega Greninja ex",
  variants: [
    {
      variant: GRENINJA,
      name: "Mega Greninja ex-C1-042&Greninja ex-B1-073",
      firstSeen: "2025-10-31",
      lastSeen: "2026-11-02",
      peakShare: 0.13,
      peakDate: "2026-10-29",
      cards: ["2:b2b-007", "1:b1-073", "2:a1-004"],
      eras: [{ era: "b1", date: "2025-12-16" }],
    },
    {
      variant: "mega-greninja-ex-c1-042&greninja-a1-089",
      name: "Mega Greninja ex-C1-042&Greninja-A1-089",
      firstSeen: "2025-11-01",
      lastSeen: "2026-01-31",
      peakShare: 0.04,
      peakDate: "2025-12-01",
      cards: ["1:b2b-007"],
      eras: [{ era: "b1a", date: "2026-01-28" }],
    },
  ],
};

const liveDeck = (name: string, powerScore: number, icons: [string, string | null], cardIds: string[] = [], expectedWinRate = 0.52) => ({
  id: name,
  name,
  powerScore,
  expectedWinRate,
  iconPrimary: { name: icons[0], image: "https://raw.githubusercontent.com/chase-manning/pokemon-tcg-pocket-cards/refs/heads/main/images/a1/1.webp" },
  iconSecondary: icons[1] === null ? null : { name: icons[1], image: "https://raw.githubusercontent.com/chase-manning/pokemon-tcg-pocket-cards/refs/heads/main/images/a1/2.webp" },
  bestList: { cards: cardIds.map((id) => ({ id })) },
});

const hubResponse = (body: unknown): Response =>
  body === undefined
    ? new Response(null, { status: 404, statusText: "Not Found" })
    : new Response(JSON.stringify(body));

const stubHubFiles = (files: Record<string, typeof GRENINJA_HUB>) =>
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const hub = url.match(/\/data\/hubs\/([^/]+)\.json$/)?.[1] ?? "";
      return Promise.resolve(hubResponse(files[hub]));
    })
  );

const renderAt = (path: string, entitlementStatus: "free" | "supporter" = "free") =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <EntitlementContext.Provider value={{ status: entitlementStatus, expiresAt: null }}>
        <AuthContext.Provider
          value={{
            user: entitlementStatus === "supporter" ? testUser({ uid: "supporter-1" }) : null,
            loading: false,
            signInFailed: false,
            signInWithGoogle: async () => {},
            signOut: async () => {},
          }}
        >
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/deck/:deckId" element={<DeckHubPage />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </EntitlementContext.Provider>
    </QueryClientProvider>
  );

beforeAll(async () => {
  await i18n.changeLanguage("en");
});

beforeEach(() => {
  stubHubFiles({ "mega-greninja-ex": GRENINJA_HUB });
  readiness.markContentReady.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  decksState.value = { decks: [], rawDecks: [], currentDeckIds: [], metaShareBySlug: {}, status: "ready" };
  matchupsState.value = { matchupsByName: null, loading: false, error: null };
});

describe("DeckHubPage", () => {
  it("shows the model-expected win rate for a current variant excluded by the tier-list quota", async () => {
    decksState.value = {
      decks: [liveDeck(VENUSAUR, 1, ["Venusaur ex", null])],
      rawDecks: [{ id: GRENINJA, name: GRENINJA, powerScore: 0.9, expectedWinRate: 0.52, lists: [{ cards: ["2:b2b-007"], score: 0.5, strength: 0.5 }] }],
      currentDeckIds: [GRENINJA],
      metaShareBySlug: {},
      status: "ready",
    };
    renderAt("/deck/mega-greninja-ex");
    await waitFor(() => expect(screen.getByText("52.0% model-expected win rate")).toBeTruthy());
  });

  it("hides a current variant with no resolvable list from the hub rows", async () => {
    decksState.value = {
      decks: [liveDeck(VENUSAUR, 1, ["Venusaur ex", null])],
      rawDecks: [{ id: GRENINJA, name: GRENINJA, powerScore: 0.9, expectedWinRate: 0.52, lists: [] }],
      currentDeckIds: [GRENINJA],
      metaShareBySlug: {},
      status: "ready",
    };
    renderAt("/deck/mega-greninja-ex");
    await waitFor(() => expect(screen.queryByText("52.0% model-expected win rate")).toBeNull());
    expect(screen.queryByText("Mega Greninja ex-C1-042&Greninja ex-B1-073")).toBeNull();
  });

  it("renders a known hub from the deck route parameter", () => {
    renderAt("/deck/mega-greninja-ex");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Mega Greninja ex Deck");
    expect(screen.queryByText("not found page")).toBeNull();
  });

  it("translates the hub title into the active language", async () => {
    await i18n.changeLanguage("de");
    renderAt("/deck/mega-greninja-ex");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Mega Greninja ex-Deck");
    await i18n.changeLanguage("en");
  });

  it("does not claim the hub is out of meta when decks fail to load", () => {
    decksState.value = { decks: null, metaShareBySlug: {}, status: "error", error: new Error("offline") };
    renderAt("/deck/mega-greninja-ex");
    expect(screen.queryByText(/Not in the current/)).toBeNull();
  });

  it("lists live variants by power score, highest first, with unscored decks last", () => {
    decksState.value = {
      decks: [
        { id: "mega-altaria-ex-b1-102", name: "mega-altaria-ex-b1-102", powerScore: 40, expectedWinRate: 0.5 },
        { id: "mega-altaria-ex-b1-102&espeon-b3a-020", name: "mega-altaria-ex-b1-102&espeon-b3a-020", powerScore: null, expectedWinRate: 0.6 },
        { id: "mega-altaria-ex-b1-102&greninja-a1-089", name: "mega-altaria-ex-b1-102&greninja-a1-089", powerScore: 70, expectedWinRate: 0.4 },
      ] as unknown[],
      metaShareBySlug: {},
      status: "ready",
    };
    renderAt("/deck/mega-altaria-ex");
    const hrefs = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "")
      .filter((href) => href.startsWith("/deck/mega-altaria-ex-b1-102"));
    expect(hrefs).toEqual([
      "/deck/mega-altaria-ex-b1-102&greninja-a1-089/",
      "/deck/mega-altaria-ex-b1-102/",
      "/deck/mega-altaria-ex-b1-102&espeon-b3a-020/",
    ]);
  });

  it("names a live variant with its resolved icon names, as the deck page does", () => {
    decksState.value = {
      decks: [
        {
          id: "mega-greninja-ex-c1-042&greninja-ex-b1-073",
          name: "mega-greninja-ex-c1-042&greninja-ex-b1-073",
          powerScore: 1,
          expectedWinRate: 0.5,
          iconPrimary: { name: "Mega Greninja ex" },
          iconSecondary: { name: "Greninja ex" },
        },
      ] as unknown[],
      metaShareBySlug: {},
      status: "ready",
    };
    renderAt("/deck/mega-greninja-ex");
    expect(screen.getByText("Mega Greninja ex / Greninja ex")).toBeTruthy();
  });

  it("drops the card ID fragments from a live variant whose icons are missing", () => {
    decksState.value = {
      decks: [{ id: "mega-altaria-ex-b1-102", name: "mega-altaria-ex-b1-102", powerScore: 40, expectedWinRate: 0.5 }] as unknown[],
      metaShareBySlug: {},
      status: "ready",
    };
    renderAt("/deck/mega-altaria-ex");
    expect(screen.getByText("Mega Altaria ex")).toBeTruthy();
    expect(screen.queryByText(/B1 102|B1-102/)).toBeNull();
  });

  it("keeps the locale on variant links", () => {
    decksState.value = {
      decks: [{ id: "mega-altaria-ex-b1-102", name: "mega-altaria-ex-b1-102", powerScore: 40, expectedWinRate: 0.5 }] as unknown[],
      metaShareBySlug: {},
      status: "ready",
    };
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <EntitlementContext.Provider value={{ status: "free", expiresAt: null }}>
          <MemoryRouter initialEntries={["/ja/deck/mega-altaria-ex"]}>
            <Routes>
              <Route path="/ja/deck/:deckId" element={<DeckHubPage />} />
            </Routes>
          </MemoryRouter>
        </EntitlementContext.Provider>
      </QueryClientProvider>
    );
    const hrefs = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "")
      .filter((href) => href.includes("mega-altaria-ex-b1-102"));
    expect(hrefs).toEqual(["/ja/deck/mega-altaria-ex-b1-102/"]);
  });

  it("explains the archive era filter to a free viewer instead of hiding history behind it", async () => {
    renderAt("/deck/mega-greninja-ex");

    expect(await screen.findByText("Variant history")).toBeTruthy();
    expect(screen.getByText("This archive filter is for Supporters only.")).toBeTruthy();
    expect(screen.queryByLabelText("Archive era")).toBeNull();
  });

  it("filters frozen variant history by era for a supporter", async () => {
    stubHubFiles({
      "mega-greninja-ex": {
        ...GRENINJA_HUB,
        variants: [
          GRENINJA_HUB.variants[0],
          { ...GRENINJA_HUB.variants[1], firstSeen: "2026-01-15", lastSeen: "2026-02-01" },
        ],
      },
    });
    renderAt("/deck/mega-greninja-ex", "supporter");

    expect(await screen.findByText("Variant history")).toBeTruthy();
    const select = await screen.findByLabelText("Archive era");
    const before = variantRows().length;
    fireEvent.change(select, { target: { value: "b1" } });
    await waitFor(() => expect(variantRows().length).toBeLessThan(before));
    expect(variantRows()).toHaveLength(1);
    expect(variantRows()[0]?.textContent).toContain("Seen from 31 Oct 2025");
  });

  it("keeps the menu and displayed history consistent for an era outside the menu", async () => {
    decksState.value = { decks: [liveDeck(GRENINJA, 70, ["Mega Greninja ex", "Greninja ex"])], metaShareBySlug: {}, status: "ready" };
    renderAt("/deck/mega-greninja-ex?era=invalid", "supporter");

    expect(await screen.findByText("Variant history")).toBeTruthy();
    const select = await screen.findByLabelText<HTMLSelectElement>("Archive era");
    expect(select.value).toBe("");
    const heading = screen.getByText("Variant history");
    const section = heading.closest("section") ?? document;
    const rows = Array.from(section.querySelectorAll("li"));
    expect(rows).toHaveLength(2);
    expect(document.body.textContent).not.toContain("No archived variants were seen in this era.");
  });

  it("renders not found for a slug outside the archive", () => {
    renderAt("/deck/does-not-exist");
    expect(screen.getByText("not found page")).toBeTruthy();
  });

  it("shows the breakdown section with an unavailable line when the hub file fails", async () => {
    stubHubFiles({});
    renderAt("/deck/mega-greninja-ex");

    expect(await screen.findByText("Card breakdown")).toBeTruthy();
    expect(screen.getByText(/unavailable for the .* window/)).toBeTruthy();
    expect(screen.queryByText(/archive below is still current/)).toBeNull();
    expect(screen.queryByText("Variant history")).toBeNull();
  });
});

describe("DeckHubPage content", () => {
  const liveGreninja = liveDeck(GRENINJA, 70, ["Mega Greninja ex", "Greninja ex"]);

  it("distinguishes the model-expected variant rate from the observed matchup rate", async () => {
    decksState.value = {
      decks: [liveDeck(VENUSAUR, 1, ["Venusaur ex", null])],
      rawDecks: [{ id: GRENINJA, name: GRENINJA, powerScore: 0.9, expectedWinRate: 0.62, lists: [{ cards: ["2:b2b-007"], score: 0.5, strength: 0.5 }] }],
      currentDeckIds: [GRENINJA],
      metaShareBySlug: {},
      status: "ready",
    };
    renderAt("/deck/mega-greninja-ex");

    expect(await screen.findByText("62.0% model-expected win rate")).toBeTruthy();
    expect(screen.queryByText("62.0% win rate")).toBeNull();
    expect(screen.queryByText(/^\d+\.\d% win rate$/)).toBeNull();
  });

  it("shows each live variant with its own zoomed hero artwork", async () => {
    decksState.value = { decks: [liveGreninja], metaShareBySlug: {}, status: "ready" };
    renderAt("/deck/mega-greninja-ex");

    const variantLink = await screen.findByRole("link", { name: /Mega Greninja ex \/ Greninja ex/ });
    const images = variantLink.querySelectorAll("img");
    expect(images.length).toBe(2);
    expect(images[0]).toHaveAttribute("srcset");
  });

  it("lists only the cards shared by every variant, at the common copy count", async () => {
    decksState.value = { decks: [liveGreninja], metaShareBySlug: {}, status: "ready" };
    renderAt("/deck/mega-greninja-ex");
    const charmander = await screen.findByAltText("Charmander");
    expect(charmander.closest("li")?.textContent).toBe("1Charmander");
    expect(charmander).toHaveAttribute("srcset");
    fireEvent.error(charmander);
    const fallenBack = charmander.getAttribute("src") ?? "";
    expect(fallenBack).toBeTruthy();
    expect(fallenBack).not.toContain("/thumbs/");
    expect(charmander).not.toHaveAttribute("srcset");
    expect(screen.queryByAltText("Greninja ex")).toBeNull();
    expect(screen.queryByAltText("Venusaur ex")).toBeNull();
    expect(charmander.getAttribute("src")).toBeTruthy();
  });

  it("shows the shared-core empty state when no card appears in every variant", async () => {
    stubHubFiles({
      "mega-greninja-ex": {
        ...GRENINJA_HUB,
        variants: [
          { ...GRENINJA_HUB.variants[0], cards: ["2:b2b-007"] },
          { ...GRENINJA_HUB.variants[1], cards: ["1:b1-073"] },
        ],
      },
    });
    decksState.value = { decks: [liveGreninja], metaShareBySlug: {}, status: "ready" };
    renderAt("/deck/mega-greninja-ex");
    expect(
      await screen.findByText("No card appears in every variant of this archetype.")
    ).toBeTruthy();
  });

  it("lists the cards shared by every variant when the hub is retired", async () => {
    renderAt("/deck/mega-greninja-ex");
    const charmander = await screen.findByAltText("Charmander");
    expect(charmander.closest("li")?.textContent).toBe("1Charmander");
  });

  it("shows the three best and three worst matchups, leaving out games below the minimum", async () => {
    decksState.value = {
      decks: [
        liveGreninja,
        liveDeck(VENUSAUR, 10, ["Venusaur ex", "Bulbasaur"]),
        liveDeck("greninja-b1-073", 5, ["Greninja", null]),
        liveDeck("zoroark-ex-b3-106", 3, ["Zoroark ex", null]),
      ],
      metaShareBySlug: {},
      status: "ready",
    };
    matchupsState.value = {
      matchupsByName: {
        [GRENINJA]: [
          { name: VENUSAUR, winRate: 0.7, totalGames: 30 },
          { name: "greninja-b1-073", winRate: 0.2, totalGames: 25 },
          { name: "zoroark-ex-b3-106", winRate: 0.9, totalGames: 19 },
        ],
      },
      loading: false, error: null,
    };
    renderAt("/deck/mega-greninja-ex");
    expect(await screen.findByText("70.0%")).toBeTruthy();
    expect(screen.getByText("Venusaur ex / Bulbasaur")).toBeTruthy();
    expect(screen.getByText("20.0%")).toBeTruthy();
    expect(screen.queryByText(/Zoroark/)).toBeNull();
  });

  it("hides the matchups section when the strongest deck has only its Total row", async () => {
    decksState.value = { decks: [liveGreninja], metaShareBySlug: {}, status: "ready" };
    matchupsState.value = {
      matchupsByName: { [GRENINJA]: [{ name: "Total", winRate: 0.55, totalGames: 400 }] },
      loading: false, error: null,
    };
    renderAt("/deck/mega-greninja-ex");

    expect(await screen.findByText("Cards shared by every variant")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Matchups" })).toBeNull();
    expect(screen.queryByText(/Not enough games against other decks/)).toBeNull();
    expect(screen.queryByText("Best matchups")).toBeNull();
  });

  it("links up to three similar current decks from other hubs with their shared card counts", async () => {
    decksState.value = {
      decks: [
        liveGreninja,
        liveDeck(VENUSAUR, 10, ["Venusaur ex", "Bulbasaur"], ["a1-004", "b2b-007"]),
        liveDeck("greninja-b1-073", 5, ["Greninja", null], ["b1-073"]),
        liveDeck("zoroark-ex-b3-106", 3, ["Zoroark ex", null], ["a1-001"]),
      ],
      metaShareBySlug: {},
      status: "ready",
    };
    renderAt("/deck/mega-greninja-ex");
    const venusaur = await screen.findByRole("link", { name: /Venusaur ex \/ Bulbasaur/ });
    expect(venusaur.getAttribute("href")).toBe(`/deck/${VENUSAUR}/`);
    expect(screen.getByText("1 shared card")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Zoroark/ })).toBeNull();
  });

  it("lists every variant of the hub newest first, with its peak share and date", async () => {
    decksState.value = { decks: [liveGreninja], metaShareBySlug: {}, status: "ready" };
    renderAt("/deck/mega-greninja-ex");
    await screen.findByText("13.0% peak");
    const peaks = screen.getAllByText(/% peak$/).map((node) => node.textContent);
    expect(peaks).toEqual(["13.0% peak", "4.0% peak"]);
  });

  it("separates the seen range from the peak line in each history row", async () => {
    decksState.value = { decks: [liveGreninja], metaShareBySlug: {}, status: "ready" };
    renderAt("/deck/mega-greninja-ex");
    const seen = (await screen.findAllByText("Seen from 31 Oct 2025 to 2 Nov 2026")).find(
      (node) => node.closest("li")?.textContent?.includes("13.0% peak")
    );
    expect(seen?.closest("li")?.textContent).toBe(
      "Mega Greninja ex / Greninja ex13.0% peakSeen from 31 Oct 2025 to 2 Nov 2026"
    );
  });

  it("summarises the archetype in a stat band with the current and peak figures", async () => {
    decksState.value = {
      decks: [liveGreninja],
      metaShareBySlug: { [GRENINJA]: { share: 0.015, windowGames: 150 } },
      status: "ready",
    };
    matchupsState.value = {
      matchupsByName: { [GRENINJA]: [{ name: "Total", winRate: 0.55, totalGames: 400 }] },
      loading: false,
      error: null,
    };
    renderAt("/deck/mega-greninja-ex");

    expect(await screen.findByText("Peak share")).toBeTruthy();
    expect(screen.getByText("Combined observed win rate")).toBeTruthy();
    expect(screen.getByText("55.0%")).toBeTruthy();
    expect(screen.getByText("Combined meta share")).toBeTruthy();
    expect(screen.getByText("100.0%")).toBeTruthy();
    expect(screen.getByText("Across 400 matches")).toBeTruthy();
    expect(screen.getByText("Across 1 variants · 150 qualified matches of 150")).toBeTruthy();
    expect(screen.getAllByText("13.0%").length).toBeGreaterThan(0);
    const tracked = screen.getByText("Variants tracked");
    expect(tracked.parentElement?.textContent).toContain("Variants tracked2Seen from");
  });

  it("combines variant totals by games played, keeping variant figures on their rows", async () => {
    const secondVariant = "mega-greninja-ex-c1-042&greninja-a1-089";
    decksState.value = {
      decks: [
        liveDeck(GRENINJA, 70, ["Mega Greninja ex", "Greninja ex"], [], 0.52),
        liveDeck(secondVariant, 40, ["Mega Greninja ex", "Greninja"], [], 0.6),
      ],
      metaShareBySlug: {
        [GRENINJA]: { share: 0.006, windowGames: 60 },
        [secondVariant]: { share: 0.007, windowGames: 70 },
      },
      status: "ready",
    };
    matchupsState.value = {
      matchupsByName: {
        [GRENINJA]: [{ name: "Total", winRate: 0.5, totalGames: 100 }],
        [secondVariant]: [{ name: "Total", winRate: 0.8, totalGames: 300 }],
      },
      loading: false,
      error: null,
    };
    renderAt("/deck/mega-greninja-ex");

    const winRate = await screen.findByText("Combined observed win rate");
    expect(winRate.parentElement?.textContent).toContain("72.5%");
    expect(winRate.parentElement?.textContent).toContain("Across 400 matches");
    const metaShare = screen.getByText("Combined meta share");
    expect(metaShare.parentElement?.textContent).toContain("100.0%");
    expect(metaShare.parentElement?.textContent).toContain(
      "Across 2 variants · 130 qualified matches of 130"
    );
    expect(screen.getByText("52.0% model-expected win rate · 0.6% meta share")).toBeTruthy();
    expect(screen.getByText("60.0% model-expected win rate · 0.7% meta share")).toBeTruthy();
  });

  it("writes the summary paragraph from the hub data and the live status", async () => {
    decksState.value = {
      decks: [liveGreninja],
      metaShareBySlug: { [GRENINJA]: { share: 0.1, windowGames: 100 } },
      status: "ready",
    };
    matchupsState.value = {
      matchupsByName: { [GRENINJA]: [{ name: "Total", winRate: 0.52, totalGames: 400 }] },
      loading: false,
      error: null,
    };
    renderAt("/deck/mega-greninja-ex");
    expect(await screen.findByText(/Mega Greninja ex is tracked on Top Pocket Decks in 2 variants/)).toBeTruthy();
    expect(screen.getByText(/Its first sighting was on 31 Oct 2025/)).toBeTruthy();
    expect(screen.getByText(/observed win rate of 52\.0% and a 100\.0% combined meta share/)).toBeTruthy();
  });

  it("labels the strongest variant fallback as variant-specific, never combined or observed", async () => {
    decksState.value = {
      decks: [liveGreninja],
      metaShareBySlug: { [GRENINJA]: { share: 0.015, windowGames: 150 } },
      status: "ready",
    };
    matchupsState.value = { matchupsByName: {}, loading: false, error: null };
    renderAt("/deck/mega-greninja-ex");

    expect(screen.queryByText("Combined observed win rate")).toBeNull();
    const fallback = screen.getByText("Top-ranked variant · model-expected");
    expect(fallback.parentElement?.textContent).toContain("52.0%");
    expect(document.body.textContent).not.toContain("{{variants}}");
    expect(document.body.textContent).not.toContain("Across its variants, this archetype has an observed");
    expect(
      await screen.findByText(
        "Its top-ranked variant has a model-expected win rate of 52.0% in the current tournament data; no combined observed total is recorded yet."
      )
    ).toBeTruthy();
  });

  it("omits the combined share stat entirely when meta-share data is absent", async () => {
    decksState.value = {
      decks: [liveGreninja],
      metaShareBySlug: null,
      status: "ready",
    };
    matchupsState.value = {
      matchupsByName: { [GRENINJA]: [{ name: "Total", winRate: 0.55, totalGames: 400 }] },
      loading: false,
      error: null,
    };
    renderAt("/deck/mega-greninja-ex");

    expect(await screen.findByText("Combined observed win rate")).toBeTruthy();
    expect(screen.queryByText("Combined meta share")).toBeNull();
    expect(document.body.textContent).not.toContain("0.0%");
  });

  it("describes a present combined win rate as observed even when share data is absent", async () => {
    decksState.value = {
      decks: [liveGreninja],
      metaShareBySlug: null,
      status: "ready",
    };
    matchupsState.value = {
      matchupsByName: { [GRENINJA]: [{ name: "Total", winRate: 0.55, totalGames: 400 }] },
      loading: false,
      error: null,
    };
    renderAt("/deck/mega-greninja-ex");

    expect(await screen.findByText("Combined observed win rate")).toBeTruthy();
    expect(screen.getByText("55.0%")).toBeTruthy();
    expect(
      await screen.findByText(
        "Across its 1 live variants, this archetype has an observed win rate of 55.0% in the current tournament data."
      )
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain("no combined observed total is recorded yet");
    expect(document.body.textContent).not.toContain("{{variants}}");
  });

  it("names the win-rate population in the SEO sentence under partial missingness", async () => {
    const secondVariant = "mega-greninja-ex-c1-042&greninja-a1-089";
    decksState.value = {
      decks: [
        liveDeck(GRENINJA, 70, ["Mega Greninja ex", "Greninja ex"], [], 0.52),
        liveDeck(secondVariant, 40, ["Mega Greninja ex", "Greninja"], [], 0.6),
      ],
      metaShareBySlug: { [GRENINJA]: { share: 0.006, windowGames: 60 } },
      status: "ready",
    };
    matchupsState.value = {
      matchupsByName: {
        [GRENINJA]: [{ name: "Total", winRate: 0.5, totalGames: 100 }],
        [secondVariant]: [{ name: "Total", winRate: 0.8, totalGames: 300 }],
      },
      loading: false,
      error: null,
    };
    renderAt("/deck/mega-greninja-ex");

    // share exists for the first variant only, so the full combined sentence
    // still renders, keyed to the two-variant win-rate population
    expect(await screen.findByText(/Across its 2 live variants, this archetype has an observed win rate of 72\.5% and a 100\.0% combined meta share/)).toBeTruthy();
    expect(document.body.textContent).not.toContain("Across its 1 live variants");
  });

  it("names the strongest variant as the Matchups population and states the core scope", async () => {
    decksState.value = {
      decks: [
        liveGreninja,
        liveDeck(VENUSAUR, 10, ["Venusaur ex", "Bulbasaur"]),
      ],
      metaShareBySlug: {},
      status: "ready",
    };
    matchupsState.value = {
      matchupsByName: {
        [GRENINJA]: [
          { name: "Total", winRate: 0.55, totalGames: 400 },
          { name: VENUSAUR, winRate: 0.7, totalGames: 30 },
        ],
      },
      loading: false,
      error: null,
    };
    renderAt("/deck/mega-greninja-ex");

    expect(await screen.findByText("Top-ranked variant matchups")).toBeTruthy();
    expect(screen.getByText(/Observed rates for Mega Greninja ex \/ Greninja ex only/)).toBeTruthy();
    expect(screen.getByText("This archetype has 2 recorded variants.")).toBeTruthy();
  });

  it("states the last sighting and the covered expansion when the hub has no live variant", async () => {
    decksState.value = {
      decks: [{ id: "other-a1-001", name: "other-a1-001", powerScore: null, expectedWinRate: 0.5, bestList: { cards: [] }, lists: [{ cards: ["2:c1-018"] }] }] as unknown[],
      metaShareBySlug: {},
      status: "ready",
    };
    renderAt("/deck/mega-greninja-ex");
    expect(await screen.findByText(/was last seen on 2 Nov 2026/)).toBeTruthy();
    expect(document.body.textContent).toContain("current meta for Dual Fusion.");
  });

  it("states the last sighting without naming an expansion while the decks cover none", async () => {
    renderAt("/deck/mega-greninja-ex");
    expect(await screen.findByText(/was last seen on 2 Nov 2026 and is not in the current meta./)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Dual Fusion/);
  });

  it("marks the content ready only once the hub file and the cards have loaded", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    renderAt("/deck/mega-greninja-ex");
    expect(readiness.markContentReady).not.toHaveBeenCalledWith(true);
    vi.unstubAllGlobals();
    stubHubFiles({ "mega-greninja-ex": GRENINJA_HUB });
    renderAt("/deck/mega-greninja-ex");
    await waitFor(() => expect(readiness.markContentReady).toHaveBeenLastCalledWith(true));
  });
});

describe("DeckHubPage tiny shares", () => {
  it("shows a peak share above zero and under 0.05% as under 0.1%", async () => {
    stubHubFiles({
      "mega-greninja-ex": {
        ...GRENINJA_HUB,
        variants: [
          { ...GRENINJA_HUB.variants[0], peakShare: 0.0002, peakDate: "2026-10-29" },
          { ...GRENINJA_HUB.variants[1], peakShare: 0.0001, peakDate: "2025-12-01" },
        ],
      },
    });
    renderAt("/deck/mega-greninja-ex");
    expect(await screen.findAllByText("<0.1% peak")).toHaveLength(2);
    expect(screen.getByText(/peak share was <0\.1% on 29 Oct 2026/)).toBeTruthy();
  });
});

describe("DeckHubPage landmarks", () => {
  it("renders no main element of its own inside the layout's main", () => {
    decksState.value = { decks: [], metaShareBySlug: {}, status: "ready" };
    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <EntitlementContext.Provider value={{ status: "free", expiresAt: null }}>
          <main>
            <MemoryRouter initialEntries={["/deck/mega-greninja-ex"]}>
              <Routes>
                <Route path="/deck/:deckId" element={<DeckHubPage />} />
              </Routes>
            </MemoryRouter>
          </main>
        </EntitlementContext.Provider>
      </QueryClientProvider>
    );
    expect(container.querySelectorAll("main")).toHaveLength(1);
  });
});

describe("DeckHubPage dates in UTC", () => {
  it("shows a UTC calendar day whatever the local time zone", async () => {
    const previous = process.env.TZ;
    process.env.TZ = "America/Los_Angeles";
    try {
      stubHubFiles({
        "mega-greninja-ex": {
          ...GRENINJA_HUB,
          variants: [
            {
              ...GRENINJA_HUB.variants[0],
              firstSeen: "2026-03-05",
              lastSeen: "2026-03-05",
              peakShare: 0.05,
              peakDate: "2026-03-05",
            },
            GRENINJA_HUB.variants[1],
          ],
        },
      });
      renderAt("/deck/mega-greninja-ex");
      const seen = await screen.findByText("Seen from 5 Mar 2026 to 5 Mar 2026");
      expect(seen.closest("li")?.textContent).toContain("5.0% peak");
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });
});

describe("DeckHubPage head", () => {
  it("sets the document title and description when the hub renders", async () => {
    decksState.value = {
      decks: [liveDeck(GRENINJA, 70, ["Mega Greninja ex", "Greninja ex"])],
      metaShareBySlug: {},
      status: "ready",
    };
    renderAt("/deck/mega-greninja-ex");
    await waitFor(() => expect(document.title).toBe("Mega Greninja ex Deck | Pokemon TCG Pocket"));
    expect(document.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(
      "Mega Greninja ex Pokemon TCG Pocket deck variants, win rates and meta share from current tournament data."
    );
  });
});

describe("DeckHubPage without live data", () => {
  it("makes no meta claim in the summary paragraph when live deck data is unavailable", async () => {
    decksState.value = { decks: null, metaShareBySlug: {}, status: "error", error: new Error("offline") };
    renderAt("/deck/mega-greninja-ex");
    expect(await screen.findByText(/is tracked on Top Pocket Decks/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/was last seen on|not in the current meta/);
  });
});

describe("DeckHubPage card breakdown", () => {
  it("aggregates every published list with inclusions, copies and the under-10% fold", async () => {
    const common = Array.from({ length: 20 }, () => ["2:a1-004", "1:a1-219"]);
    const withRare = common.map((list, index) => (index === 0 ? [...list, rare()] : list));
    decksState.value = {
      decks: [],
      rawDecks: [
        {
          name: GRENINJA,
          lists: withRare.map((cards) => ({ cards, score: 0.5, strength: 0.5 })),
        },
      ],
      currentDeckIds: [],
      metaShareBySlug: {},
      status: "ready",
    };
    matchupsState.value = { matchupsByName: {}, loading: false, error: null };
    renderAt("/deck/mega-greninja-ex");

    expect(await screen.findByText("Card breakdown")).toBeTruthy();
    expect(screen.getByText(/Across 20 published lists/)).toBeTruthy();
    expect(screen.getAllByText(/in 20 of 20 lists · 100\.0%/).length).toBeGreaterThan(0);
    const fold = screen.getByRole("button", { name: /Show 1 rarer card/ });
    expect(fold.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(fold);
    expect(screen.getByRole("button", { name: /Hide rarer cards/ }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/in 1 of 20 lists · 5\.0%/)).toBeTruthy();
  });

  it("states the unavailable state when no published lists exist in the window", async () => {
    decksState.value = {
      decks: [],
      rawDecks: [{ name: GRENINJA, lists: [] }],
      currentDeckIds: [],
      metaShareBySlug: {},
      status: "ready",
    };
    matchupsState.value = { matchupsByName: {}, loading: false, error: null };
    renderAt("/deck/mega-greninja-ex");

    expect(await screen.findByText("Card breakdown")).toBeTruthy();
    expect(screen.getByText("No published lists for this archetype in the selected window yet.")).toBeTruthy();
  });

  it("shows loading in the breakdown while the window lists resolve instead of claiming emptiness", async () => {
    decksState.value = {
      decks: null,
      rawDecks: null,
      currentDeckIds: null,
      metaShareBySlug: {},
      status: "loading",
    };
    matchupsState.value = { matchupsByName: null, loading: true, error: null };
    renderAt("/deck/mega-greninja-ex");

    expect(await screen.findByText("Card breakdown")).toBeTruthy();
    expect(screen.getByText("Loading...")).toBeTruthy();
    expect(screen.queryByText("No published lists for this archetype in the selected window yet.")).toBeNull();
  });

  it("shows unavailable in the breakdown on a decks error instead of claiming no lists", async () => {
    decksState.value = {
      decks: null,
      rawDecks: null,
      currentDeckIds: null,
      metaShareBySlug: {},
      status: "error",
      error: new Error("offline"),
    };
    matchupsState.value = { matchupsByName: null, loading: false, error: null };
    renderAt("/deck/mega-greninja-ex");

    expect(await screen.findByText("Card breakdown")).toBeTruthy();
    expect(screen.getAllByText("Live deck statistics are unavailable for the 30d window right now.").length).toBeGreaterThan(0);
    expect(screen.queryByText("No published lists for this archetype in the selected window yet.")).toBeNull();
  });

  it("names the window in the similar decks section when live decks fail", async () => {
    decksState.value = {
      decks: null,
      rawDecks: null,
      currentDeckIds: null,
      metaShareBySlug: {},
      status: "error",
      error: new Error("offline"),
    };
    matchupsState.value = { matchupsByName: null, loading: false, error: null };
    renderAt("/deck/mega-greninja-ex");

    expect(await screen.findByText("Card breakdown")).toBeTruthy();
    expect(screen.getAllByText("Live deck statistics are unavailable for the 30d window right now.").length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText("No current deck shares cards with this list.")).toBeNull();
  });

  it("names the window when share data fails while keeping healthy sections", async () => {
    decksState.value = {
      decks: [liveDeck(GRENINJA, 70, ["Mega Greninja ex", "Greninja ex"])],
      rawDecks: [],
      currentDeckIds: [],
      metaShareBySlug: {},
      metaShareUnavailable: true,
      status: "ready",
    };
    matchupsState.value = {
      matchupsByName: { [GRENINJA]: [{ name: "Total", winRate: 0.5, totalGames: 100 }] },
      loading: false,
      error: null,
    };
    renderAt("/deck/mega-greninja-ex");

    expect(
      await screen.findByText("Meta share and match counts are unavailable for the 30d window right now.")
    ).toBeTruthy();
    expect(await screen.findByText("Card breakdown")).toBeTruthy();
  });

  it("names the window and keeps the model estimate when matchups fail", async () => {
    decksState.value = {
      decks: [liveDeck(GRENINJA, 70, ["Mega Greninja ex", "Greninja ex"], [], 0.52)],
      rawDecks: [],
      currentDeckIds: [],
      metaShareBySlug: {},
      status: "ready",
    };
    matchupsState.value = { matchupsByName: null, loading: false, error: new Error("offline") };
    renderAt("/deck/mega-greninja-ex");

    expect(
      await screen.findByText("Matchup data for the 30d window didn't load. Refresh the page to try again.")
    ).toBeTruthy();
    expect(screen.getByText("52.0%")).toBeTruthy();
  });
});
