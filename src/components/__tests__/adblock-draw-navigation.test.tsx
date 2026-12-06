/**
 * The visible notice's draw survives navigations that never commit: a lazy
 * tier-list chunk held open keeps the current variant and spends nothing, a
 * same-route rerender keeps it, a locale-only change keeps it, and a committed
 * route change still draws exactly once. The notice sits in the app shell
 * while pages load lazily, which is the structure this file reproduces.
 */

import { lazy, Suspense, type ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, Link } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import AdBlockerNotice from "../AdBlockerNotice";
import i18n from "../../i18n";
import { resetPageDraw } from "../../ads/adblock-draw";

const state = vi.hoisted(() => ({ blocked: true }));

vi.mock("../../ads/useAdsState", () => ({
  __esModule: true,
  default: () => ({ useReal: true, showAds: true, resolved: true, reserved: true }),
}));

vi.mock("../../ads/useAdBlocked", () => ({
  __esModule: true,
  default: vi.fn((enabled: boolean) => enabled && state.blocked),
}));

vi.mock("../../app/use-is-premium", () => ({ __esModule: true, default: () => false }));

vi.mock("../../app/use-meta-window", () => ({
  __esModule: true,
  useMetaWindow: () => ({ window: "20d", setWindow: vi.fn() }),
}));

const deckPayload = vi.hoisted(() => ({
  loadPremiumArtefact: vi.fn(),
  fetchBestDecks: vi.fn(() => Promise.resolve([] as unknown[])),
}));

vi.mock("../../app/deck-payload", () => ({
  __esModule: true,
  ...deckPayload,
}));

vi.mock("../../app/premium-data", () => ({
  __esModule: true,
  loadPremiumArtefact: vi.fn(),
  PremiumAccessError: class PremiumAccessError extends Error {},
}));

// the tier-list chunk is a controllable promise: held open it models the
// abandoned lazy navigation, resolved it models the committed one
const tierChunk = vi.hoisted(() => ({
  resolve: null as null | ((value: { default: ComponentType }) => void),
  promise: null as null | Promise<{ default: ComponentType }>,
}));

vi.mock("../../pages/tier-list/TierListPage", () => ({ default: undefined }));

const TierPage = lazy(() => {
  tierChunk.promise ??= new Promise((resolve) => {
    tierChunk.resolve = resolve;
  });
  return tierChunk.promise as Promise<{ default: ComponentType }>;
});

const TierContent = () => (
  <>
    <span>tier page</span>
    <Link to="/deck/mega-charizard-y-ex-b1a-014&charizard-c1-018/">back to the deck</Link>
  </>
);

const Harness = () => (
  <I18nextProvider i18n={i18n}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })}>
      <MemoryRouter initialEntries={["/deck/mega-charizard-y-ex-b1a-014&charizard-c1-018/"]}>
        <AdBlockerNotice />
        <Suspense fallback={<span>loading</span>}>
          <Routes>
            <Route
              path="/deck/*"
              element={
                <>
                  <Link to="/tier-list/">to the tier list</Link>
                  <Link to="/deck/mega-charizard-y-ex-b1a-014&charizard-c1-018/?sort=power">same deck, new search</Link>
                </>
              }
            />
            <Route path="/tier-list" element={<TierPage />} />
          </Routes>
        </Suspense>
      </MemoryRouter>
    </QueryClientProvider>
  </I18nextProvider>
);

const randomCalls: number[] = [];
beforeEach(() => {
  deckPayload.loadPremiumArtefact.mockReset();
  vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((array) => {
    const view = array as Uint32Array;
    // [message, cta] pairs: 0:shiny on the first visit, then a distinguishable
    // 1:share for any committed later route
    const index = randomCalls.length;
    const pattern = index < 2 ? [0, 0] : [1, 17000];
    view.set([pattern[index % 2]]);
    randomCalls.push(index);
    return array;
  });
  randomCalls.length = 0;
});

afterEach(() => {
  cleanup();
  resetPageDraw();
  vi.restoreAllMocks();
});

const drawOf = () => screen.getByTestId("adblock-notice").getAttribute("data-draw");

describe("the notice's draw survives uncommitted and repeated renders", () => {
  it("keeps the draw through an abandoned lazy navigation and a same-route rerender", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    render(<Harness />);
    await screen.findByTestId("adblock-notice");
    expect(drawOf()).toBe("0:shiny");
    const callsBefore = randomCalls.length;
    // the abandoned lazy navigation: the tier-list chunk is held open, so the
    // transition never completes and the notice must neither change nor
    // redraw. The click runs outside act on purpose: act would force the
    // suspended transition to commit, which the real browser never does.
    const clickWithoutAct = async (element: HTMLElement) => {
      element.click();
      await new Promise((resolve) => setTimeout(resolve, 120));
    };
    await clickWithoutAct(screen.getByText("to the tier list"));
    expect(drawOf()).toBe("0:shiny");
    expect(randomCalls.length).toBe(callsBefore);
    // a same-route rerender (a search-only change) keeps the draw too
    await clickWithoutAct(screen.getByText("same deck, new search"));
    expect(drawOf()).toBe("0:shiny");
    expect(randomCalls.length).toBe(callsBefore);
    // a locale-only change keeps the variant
    await act(async () => {
      await i18n.changeLanguage("ja");
    });
    expect(drawOf()).toBe("0:shiny");
    expect(randomCalls.length).toBe(callsBefore);
  });

  it("draws once for a committed route change and keeps it on return", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    render(<Harness />);
    await screen.findByTestId("adblock-notice");
    expect(drawOf()).toBe("0:shiny");
    // a committed route change redraws once: the chunk resolves, the page
    // mounts, and the new route shows its own draw
    fireEvent.click(screen.getByText("to the tier list"));
    await act(async () => {
      tierChunk.resolve?.({ default: TierContent });
    });
    await waitFor(() => expect(screen.getByText("tier page")).toBeTruthy());
    await waitFor(() => expect(drawOf()).toBe("1:share"));
    const afterNav = randomCalls.length;
    // returning to the deck route costs at most one further draw: the
    // revisit either keeps the module's cached draw or draws once for the
    // revisited route, and never spends more than one
    fireEvent.click(screen.getByText("back to the deck"));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(["0:shiny", "1:share"]).toContain(drawOf());
    expect(randomCalls.length).toBeLessThanOrEqual(afterNav + 2);
  });
});
