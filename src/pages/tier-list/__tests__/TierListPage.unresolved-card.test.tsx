import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../../i18n";
import { ContentReadyProvider } from "../../../ads/ContentReadyContext";
import FilterContextProvider from "../../../components/FilterContext";
import { DecksProvider } from "../../../contexts/DecksContext";
import { MetaWindowProvider } from "../../../contexts/MetaWindowContext";
import TierListPage from "../TierListPage";
import publishedDecks from "../../../../public/data/best-decks.json";

vi.mock("../../../app/use-is-premium", () => ({
  __esModule: true,
  default: () => true,
  useAccountState: () => "supporter",
  windowAllowedForAccount: () => true,
}));

vi.mock("@c15t/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@c15t/react")>()),
  useConsent: () => false,
}));

vi.mock("../../../app/use-expansions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../app/use-expansions")>()),
  __esModule: true,
  default: () => [],
}));

const tileHrefs = () =>
  screen
    .getAllByTestId("deck-card-tile")
    .map((tile) => {
      const href = tile.querySelector("a")?.getAttribute("href")?.split("?")[0] ?? "";
      return decodeURIComponent(href);
    });

const optionValues = () =>
  screen
    .getAllByRole("combobox")
    .map((select) =>
      [...select.querySelectorAll("option")].flatMap((option) => {
        const value = option.getAttribute("value") ?? "";
        return value !== "" ? [value] : [];
      })
    );

const jsonResponse = (body: unknown) =>
  Promise.resolve({ ok: true, json: () => Promise.resolve(body) } as unknown as Response);

let client: QueryClient;

const renderWithProvider = () =>
  render(
    <MemoryRouter>
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={client}>
          <MetaWindowProvider initialWindow="30d">
            <ContentReadyProvider>
              <FilterContextProvider>
                <DecksProvider>
                  <TierListPage />
                </DecksProvider>
              </FilterContextProvider>
            </ContentReadyProvider>
          </MetaWindowProvider>
        </QueryClientProvider>
      </I18nextProvider>
    </MemoryRouter>
  );

const showAllDecks = async (expected: number) => {
  fireEvent.change(await screen.findByDisplayValue("30"), { target: { value: "100" } });
  await waitFor(() => expect(screen.getAllByTestId("deck-card-tile")).toHaveLength(expected));
};

const stubFeed = (decks: unknown[]) => {
  vi.spyOn(global, "fetch").mockImplementation((input) => {
    const url = String(input);
    if (url.includes("best-decks")) return jsonResponse(decks);
    if (url.includes("meta-share")) return jsonResponse({ generatedAt: "x", windowDays: 30, decks: [] });
    if (url.includes("matchup-data")) return jsonResponse({});
    return jsonResponse([]);
  });
};

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("TierListPage with an unresolved card id", () => {
  it("keeps resolved decks and filter choices when one published list names an unknown card", async () => {
    const healthy = publishedDecks as unknown as {
      name: string;
      lists: { cards: string[]; score: number; strength: number }[];
      [key: string]: unknown;
    }[];
    expect(healthy[0].lists[0].cards.length).toBeGreaterThan(0);

    stubFeed(healthy);
    const { unmount } = renderWithProvider();
    await showAllDecks(healthy.length);
    const healthyHrefs = tileHrefs();
    const healthyOptions = optionValues();
    expect(healthyOptions.some((values) => values.length > 0)).toBe(true);
    unmount();

    const corrupted = healthy.map((deck, deckIndex) =>
      deckIndex === 0
        ? {
            ...deck,
            lists: deck.lists.map((list, listIndex) =>
              listIndex === 0
                ? { ...list, cards: ["2:c99-001", ...list.cards.slice(1)] }
                : list
            ),
          }
        : deck
    );
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    stubFeed(corrupted);
    renderWithProvider();

    await showAllDecks(healthy.length);
    expect(tileHrefs()).toEqual(healthyHrefs);
    expect(screen.queryByRole("alert")).toBeNull();
    const faultOptions = optionValues();
    expect(faultOptions.some((values) => values.length > 0)).toBe(true);
    for (const [index, values] of faultOptions.entries()) {
      for (const value of values) expect(healthyOptions[index]).toContain(value);
    }
  });
});
