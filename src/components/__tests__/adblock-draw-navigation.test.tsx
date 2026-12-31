/**
 * The visible notice's draw survives navigations that never commit: a lazy
 * tier-list chunk held open keeps the current variant and spends nothing, a
 * same-route rerender keeps it, a locale-only change keeps it, and a committed
 * route change still draws exactly once. The notice sits in the app shell
 * while pages load lazily, which is the structure this file reproduces.
 */

import { lazy, Suspense } from "react";
import type { ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireUint32Array } from "../../test-utils/crypto";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, Link } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import AdBlockerNotice from "../AdBlockerNotice";
import i18n from "../../i18n";
import { resetPageDraw } from "../../ads/adblock-draw";

const clickWithoutAct = async (element: HTMLElement) => {
      element.click();
      await new Promise((resolve) => { setTimeout(resolve, 120); });
    };
const state = vi.hoisted(() => ({ blocked: true }));

vi.mock("../../ads/useAdsState", () => ({
  __esModule: true,
  default: () => ({ useReal: true, showAds: true, resolved: true, reserved: true }),
}));

vi.mock("../../ads/useAdBlocked", () => ({
  __esModule: true,
  default: vi.fn((enabled: boolean) => enabled && state.blocked),
}));

vi.mock("../../app/use-is-premium", () => ({ 
  useAccountState: () => "guest",
  windowAllowedForAccount: (_a: string, w: string) => w === "30d",
__esModule: true, default: () => false }));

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
  return tierChunk.promise;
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
    const view = requireUint32Array(array);
    // each draw differs from the last, so a cached draw cannot pass for a fresh one
    const index = randomCalls.length;
    const pairs = [
      [0, 0],
      [1, 17_000],
      [2, 150_000],
    ];
    const pair = pairs[Math.min(Math.floor(index / 2), pairs.length - 1)];
    view.set([pair[index % 2]]);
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

const copyOf = () => screen.getByTestId("adblock-notice").textContent ?? "";
const adblocker = (await import("../../locales/en_translation.json")).default.adblocker as Record<string, string>;
const plain = (value: string): string => value.replaceAll(/<\/?em>/g, "").replaceAll(/<\/?link>/g, "");

describe("the notice's draw survives uncommitted and repeated renders", () => {
  it("keeps the draw through an abandoned lazy navigation and a same-route rerender", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    render(<Harness />);
    await screen.findByTestId("adblock-notice");
    expect(drawOf()).toBe("0:shiny");
    expect(copyOf()).toContain(plain(adblocker.message0));
    const callsBefore = randomCalls.length;
    // the abandoned lazy navigation: the tier-list chunk is held open, so the
    // transition never completes and the notice must neither change nor
    // redraw. The click runs outside act on purpose: act would force the
    // suspended transition to commit, which the real browser never does.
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
    expect(copyOf()).toContain(plain(adblocker.message1));
    expect(copyOf()).toContain(plain(adblocker.ctaShare));
    expect(copyOf()).not.toContain(plain(adblocker.ctaKofi));
    const afterNav = randomCalls.length;
    // a return is a new page visit: it draws once and shows that draw's copy
    fireEvent.click(screen.getByText("back to the deck"));
    await act(async () => {
      await new Promise((resolve) => { setTimeout(resolve, 100); });
    });
    expect(randomCalls.length).toBe(afterNav + 2);
    const returned = drawOf();
    expect(returned).toBeTruthy();
    expect(returned).not.toBe("1:share");
    const [returnedMessage, returnedCta] = (returned ?? "").split(":");
    expect(copyOf()).toContain(plain(adblocker[`message${returnedMessage}`]));
    expect(copyOf()).toContain(plain(adblocker[`cta${returnedCta[0].toUpperCase()}${returnedCta.slice(1)}`]));
  });
});
