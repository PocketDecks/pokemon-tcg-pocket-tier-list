/**
 * The shiny CTA's POKéMON destination is the default ranking's leader, so its
 * activation must also select the default ranking. A visitor who arrived on
 * ?window=10d would otherwise keep that window on the deck page and land on a
 * different feed's detail, which is the defect these cases pin: the same
 * component, the real router and the real provider already on 10d.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireUint32Array } from "../../test-utils/crypto";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import AdBlockerNotice from "../AdBlockerNotice";
import { MetaWindowProvider } from "../../contexts/MetaWindowContext";
import { useMetaWindow } from "../../contexts/meta-window-state";
import { decksKey } from "../../app/query-keys";
import { fetchBestDecks, parseBestDecks } from "../../app/deck-payload";
import { DEFAULT_WINDOW, WINDOW_LENGTH_DAYS } from "../../types/meta-windows";
import type { WindowId } from "../../types/meta-windows";
import i18n from "../../i18n";
import { resetPageDraw } from "../../ads/adblock-draw";

vi.mock("../../ads/useAdsState", () => ({
  __esModule: true,
  default: () => ({ useReal: true, showAds: true, resolved: true, reserved: true }),
}));

vi.mock("../../ads/useAdBlocked", () => ({
  __esModule: true,
  default: () => true,
}));

vi.mock("../../app/use-is-premium", () => ({ 
  useAccountState: () => "supporter",
  windowAllowedForAccount: (_a: string, w: string) => w === "30d",
__esModule: true, default: () => false }));

const payload = vi.hoisted(() => ({ fetchBestDecks: vi.fn() }));

vi.mock("../../app/deck-payload", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../app/deck-payload")>();
  return { ...actual, fetchBestDecks: payload.fetchBestDecks };
});

const row = (name: string, powerScore: unknown) => ({
  name,
  lists: [{ cards: ["2:c1-010"], score: 1, strength: 1 }],
  popularity: 10,
  percentOfGames: 0.5,
  score: 0.5,
  expectedWinRate: 0.5,
  fieldCoverage: 1,
  powerScore,
  freqScore: 10,
  metaScore: null,
});

const leaderId = "hoopa-ex-b4-103&mega-absol-ex-b1-151";
const feed = (window: WindowId) =>
  parseBestDecks(
    window === DEFAULT_WINDOW
      ? [row("only-b1-200", 40), row(leaderId, 100)]
      : [row("ten-day-b1-100", 90)],
    "best-decks.json"
  );

// the deck page's visible window, taken the way the real detail takes it
const DeckStub = () => {
  const location = useLocation();
  const { window } = useMetaWindow();
  const { data } = useQuery({
    queryKey: decksKey(window),
    queryFn: () => fetchBestDecks(window),
  });
  const days = WINDOW_LENGTH_DAYS[window];
  return (
    <div>
      <span data-testid="deck-path">{location.pathname}</span>
      <span data-testid="deck-window">{window}</span>
      <span data-testid="deck-games">{`Games (${days} days): ${data?.length ?? 0}`}</span>
    </div>
  );
};

// the provider's current window, visible on every route: the claim under test
// is that a modified click does not change it in this tab
const WindowProbe = () => {
  const { window } = useMetaWindow();
  return <span data-testid="active-window">{window}</span>;
};

const harness = (initialWindow?: WindowId) => (
  <I18nextProvider i18n={i18n}>
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })}
    >
      <MemoryRouter initialEntries={["/tier-list/"]}>
        <MetaWindowProvider initialWindow={initialWindow}>
          <WindowProbe />
          <AdBlockerNotice />
          <Routes>
            <Route path="/tier-list/" element={<span>tier list</span>} />
            <Route path="/deck/*" element={<DeckStub />} />
          </Routes>
        </MetaWindowProvider>
      </MemoryRouter>
    </QueryClientProvider>
  </I18nextProvider>
);

const randomCalls: number[] = [];
beforeEach(async () => {
  payload.fetchBestDecks.mockImplementation((window: WindowId) => Promise.resolve(feed(window)));
  randomCalls.length = 0;
  vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((array) => {
    const view = requireUint32Array(array);
    view.set([0]);
    randomCalls.push(0);
    return array;
  });
  await act(async () => {
    await i18n.changeLanguage("en");
  });
});

afterEach(() => {
  cleanup();
  resetPageDraw();
  vi.restoreAllMocks();
});

describe("the shiny CTA opens the default feed's leader", () => {
  it("selects the default window when the visitor arrived on 10d", async () => {
    render(harness("10d"));
    expect(await screen.findByTestId("adblock-notice")).toHaveAttribute("data-draw", "0:shiny");
    const cta = await screen.findByRole("link", { name: "POKéMON" });
    expect(cta).toHaveAttribute("href", `/deck/${leaderId}/`);
    fireEvent.click(cta);
    expect(await screen.findByTestId("deck-window")).toHaveTextContent("30d");
    expect(screen.getByTestId("deck-path")).toHaveTextContent(`/deck/${leaderId}`);
    // a value only the default feed can produce
    expect(screen.getByTestId("deck-games")).toHaveTextContent("Games (30 days): 2");
    const windows = payload.fetchBestDecks.mock.calls.map(([window]: unknown[]) => window);
    expect(windows).toContain(DEFAULT_WINDOW);
    expect(windows.slice(windows.indexOf(DEFAULT_WINDOW))).not.toContain("10d");
  });

  it("leaves the current window alone when POKéMON opens another tab", async () => {
    // React Router runs the element's own onClick before its modified-click
    // guard, so without this the originating tab would switch to 20d even
    // though the reader only asked for a new tab
    render(harness("10d"));
    const cta = await screen.findByRole("link", { name: "POKéMON" });
    expect(cta).toHaveAttribute("href", `/deck/${leaderId}/`);
    fireEvent.click(cta, { ctrlKey: true });
    // the originating tab keeps its window, and the modified click opens
    // nothing in this one
    expect(screen.getByTestId("active-window")).toHaveTextContent("10d");
    expect(screen.queryByTestId("deck-window")).toBeNull();
    // a plain activation still switches: the guard is not a blanket refusal
    fireEvent.click(cta);
    expect(await screen.findByTestId("deck-window")).toHaveTextContent(DEFAULT_WINDOW);
  });

  it("keeps the default start unchanged", async () => {
    render(harness());
    const cta = await screen.findByRole("link", { name: "POKéMON" });
    fireEvent.click(cta);
    expect(await screen.findByTestId("deck-window")).toHaveTextContent(DEFAULT_WINDOW);
    expect(screen.getByTestId("deck-games")).toHaveTextContent("Games (30 days): 2");
  });

  it("offers no destination when no deck carries a usable score, and keeps the other actions", async () => {
    payload.fetchBestDecks.mockImplementation((window: WindowId) =>
      Promise.resolve(
        parseBestDecks(window === DEFAULT_WINDOW ? [row("bad-b1-001", "100")] : [], "best-decks.json")
      )
    );
    render(harness("10d"));
    await screen.findByTestId("adblock-notice");
    expect(await screen.findByRole("link", { name: "FIGHT" })).toHaveAttribute("href", "/tier-list/");
    expect(screen.getByRole("link", { name: "BAG" })).toHaveAttribute("href", "/expansion-list/");
    expect(screen.getByRole("button", { name: "RUN" })).toBeVisible();
    // FIGHT, BAG and RUN render whether or not the ranking has settled, so the
    // absence claim has to wait for the default-window feed to have resolved:
    // a destination added after that resolve would otherwise slip past
    await waitFor(() => expect(payload.fetchBestDecks).toHaveBeenCalledWith(DEFAULT_WINDOW));
    await act(async () => {
      await new Promise((resolve) => { setTimeout(resolve, 50); });
    });
    expect(screen.queryByRole("link", { name: "POKéMON" })).toBeNull();
  });
});
