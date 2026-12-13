import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { initReactI18next } from "react-i18next";
import i18next from "i18next";
import ComparePage from "../ComparePage";
import { ContentReadyProvider, useContentReady } from "../../../ads/ContentReadyContext";

const notifyContentReady = vi.hoisted(() => vi.fn());

vi.mock("../../../app/app-bootstrap", () => ({ notifyContentReady }));

vi.mock("../../../app/use-is-premium", () => ({ 
  useAccountState: () => "guest",
  windowAllowedForAccount: (_a: string, w: string) => w === "30d",
default: () => false }));

vi.mock("../../../app/use-decks", () => ({
  useDecks: () => ({
    decks: [
      {
        id: "altaria-espeon",
        name: "altaria-b1-184&espeon-b3a-020",
        lists: [{ cards: [], score: 1, strength: 1, energyIds: [], deckCode: null }],
        bestList: { cards: [], score: 1, strength: 1, energyIds: [], deckCode: null },
        expectedWinRate: 0.5,
        powerScore: 90,
      },
      {
        id: "charizard-pidgeot",
        name: "charizard-b1a-014&pidgeot-a1-001",
        lists: [{ cards: [], score: 1, strength: 1, energyIds: [], deckCode: null }],
        bestList: { cards: [], score: 1, strength: 1, energyIds: [], deckCode: null },
        expectedWinRate: 0.5,
        powerScore: 80,
      },
    ],
    rawDecks: [],
    metaShareBySlug: {},
    status: "ready",
    error: null,
    scoreBaseline: null,
  }),
  useMatchups: () => ({
    matchupsByName: null,
    loading: false,
    error: new Error("offline"),
  }),
}));

vi.mock("../../../app/use-theme", () => ({ useTheme: () => ({ theme: "dark", toggle: vi.fn() }) }));

const AdProbe = () => <span data-testid="ads">{useContentReady() ? "shown" : "hidden"}</span>;

describe("ComparePage readiness", () => {
  beforeAll(async () => {
    await i18next.use(initReactI18next).init({ lng: "en", fallbackLng: "en", resources: { en: { translation: {} } } });
  });

  afterEach(() => {
    delete document.documentElement.dataset.routeReady;
    notifyContentReady.mockClear();
  });

  it("settles the route for the live app while leaving advertising closed when matchups fail", async () => {
    render(
      <MemoryRouter initialEntries={["/compare"]}>
        <ContentReadyProvider>
          <ComparePage />
          <AdProbe />
        </ContentReadyProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(document.documentElement.dataset.routeReady).toBe("/compare"));
    expect(notifyContentReady).toHaveBeenCalled();
    expect(screen.getByTestId("ads")).toHaveTextContent("hidden");
  });
});
