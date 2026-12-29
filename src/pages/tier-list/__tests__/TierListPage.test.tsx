import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import TierListPage from "../TierListPage";
import { queryClient } from "../../../app/query-client";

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
const i18nState = vi.hoisted(() => ({ language: "en" }));
const decksStatus = vi.hoisted(() => ({ value: "ready" as "ready" | "error" }));

vi.mock("../../../app/use-decks", () => ({
  useDecks: () => ({
    decks: decks.value,
    metaShareBySlug: null,
    status: decksStatus.value,
    error: new Error("boom"),
  }),
}));

vi.mock("../../../app/use-filters", () => ({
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

vi.mock("../../../app/use-is-premium", () => ({
  default: () => false,
  useAccountState: () => "guest",
  windowAllowedForAccount: (_account: string, window: string) => window === "30d",
}));
vi.mock("../../../ads/ContentReadyContext", () => ({ useMarkContentReady: vi.fn() }));
vi.mock("../../../ads/AdInContent", () => ({ default: () => null }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: i18nState.language } }),
}));

describe("TierListPage", () => {
  it("announces a decks load failure and retries the decks query", () => {
    decksStatus.value = "error";
    const refetch = vi.spyOn(queryClient, "refetchQueries").mockImplementation(async () => undefined);
    try {
      render(
        <MemoryRouter>
          <TierListPage />
        </MemoryRouter>
      );

      expect(screen.getByRole("alert")).toHaveTextContent("common.loadError");
      fireEvent.click(screen.getByRole("button", { name: "loadError.retry" }));
      expect(refetch).toHaveBeenCalledTimes(1);
      expect(refetch).toHaveBeenCalledWith(expect.objectContaining({
        queryKey: expect.arrayContaining(["decks"]),
      }));
    } finally {
      refetch.mockRestore();
      decksStatus.value = "ready";
    }
  });

  it("leaves decks without a Power Score off the tier list", () => {
    decks.value = [deck("ranked-deck", "Ranked Icon", 80), deck("unranked-deck", "Unranked Icon", null)];

    render(
      <MemoryRouter>
        <TierListPage />
      </MemoryRouter>
    );

    expect(screen.getByAltText("Ranked Icon")).toBeInTheDocument();
    expect(screen.queryByAltText("Unranked Icon")).not.toBeInTheDocument();
    expect(screen.queryByTestId("unranked-row")).not.toBeInTheDocument();
  });

  it("badges only the deck that opens a published guide in the active locale", async () => {
    decks.value = [
      deck("mega-charizard-y-ex-b1a-014&charizard-c1-018", "Guide Icon", 90),
      deck("plain-deck", "Plain Icon", 70),
    ];
    i18nState.language = "en";
    render(
      <MemoryRouter>
        <TierListPage />
      </MemoryRouter>
    );
    // the production content module publishes the Charizard guide for en only
    expect(screen.getAllByTitle("tierList.guideAvailable")).toHaveLength(1);
    const badgedCard = screen.getByAltText("Guide Icon").closest("a");
    if (!badgedCard) throw new Error("missing badged card link");
    expect(badgedCard.getAttribute("href")).toContain("/deck/mega-charizard-y-ex-b1a-014&charizard-c1-018");
    // the plain deck keeps only its own link, no sign and no tab stop
    const plainCard = screen.getByAltText("Plain Icon").closest("a");
    if (!plainCard) throw new Error("missing plain card link");
    expect(plainCard.querySelector("[title]")).toBeNull();
    // a real tab sequence proves the badge is not a stop: a native button is
    // focusable without any tabindex, so the attribute check cannot answer this
    const badge = screen.getByTitle("tierList.guideAvailable");
    (badgedCard as HTMLElement).focus();
    const stops: (Element | null)[] = [];
    for (let step = 0; step < 6; step += 1) {
      await userEvent.tab();
      stops.push(document.activeElement);
    }
    expect(stops).not.toContain(badge);
    expect(stops).toContain(plainCard);
  });

  it("shows no guide badge for a locale without that guide", () => {
    decks.value = [deck("mega-charizard-y-ex-b1a-014&charizard-c1-018", "Guide Icon", 90)];
    i18nState.language = "ja";
    render(
      <MemoryRouter>
        <TierListPage />
      </MemoryRouter>
    );
    expect(screen.queryByTitle("tierList.guideAvailable")).toBeNull();
  });
});
