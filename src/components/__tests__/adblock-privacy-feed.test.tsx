/**
 * The shiny CTA resolves the default ranking's leader, so it fetches
 * best-decks.json. On the privacy page that fetch must not happen, even
 * with the adblocked shiny draw: the privacy route stays free of the
 * ranking feeds for every visitor state. The /tier-list/ case pins the
 * control, so the gate cannot simply disable the leader query.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireUint32Array } from "../../test-utils/crypto";
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import AdBlockerNotice from "../AdBlockerNotice";
import { MetaWindowProvider } from "../../contexts/MetaWindowContext";
import { parseBestDecks } from "../../app/deck-payload";
import { DEFAULT_WINDOW } from "../../types/meta-windows";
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

const payload = vi.hoisted(() => ({ fetchBestDecks: vi.fn() }));

vi.mock("../../app/deck-payload", async (importOriginal) => {
  const actual = await importOriginal<object>();
  return { ...actual, fetchBestDecks: payload.fetchBestDecks };
});

const row = (name: string) => ({
  name,
  lists: [{ cards: ["2:c1-010"], score: 1, strength: 1 }],
  popularity: 10,
  percentOfGames: 0.5,
  score: 0.5,
  expectedWinRate: 0.5,
  fieldCoverage: 1,
  powerScore: 100,
  freqScore: 10,
  metaScore: null,
});

const harness = (initialEntry: string) => (
  <I18nextProvider i18n={i18n}>
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })}
    >
      <MemoryRouter initialEntries={[initialEntry]}>
        <MetaWindowProvider>
          <AdBlockerNotice />
        </MetaWindowProvider>
      </MemoryRouter>
    </QueryClientProvider>
  </I18nextProvider>
);

beforeEach(async () => {
  payload.fetchBestDecks.mockImplementation(() =>
    Promise.resolve(parseBestDecks([row("leader-b1-200")], "best-decks.json"))
  );
  vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((array) => {
    requireUint32Array(array).set([0]);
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

describe("the shiny CTA stays off the privacy route", () => {
  it.each(["/privacy/", "/privacy", "/ja/privacy/"])(
    "does not fetch the default feed on %s with the shiny draw",
    async (initialEntry) => {
      render(harness(initialEntry));

      expect(await screen.findByTestId("adblock-notice")).toHaveAttribute(
        "data-draw",
        "0:shiny"
      );
      await act(async () => {
        await new Promise((resolve) => { setTimeout(resolve, 50); });
      });
      expect(payload.fetchBestDecks).not.toHaveBeenCalled();
    }
  );

  it("still fetches the default feed for the shiny draw on the tier list", async () => {
    render(harness("/tier-list/"));

    expect(await screen.findByTestId("adblock-notice")).toHaveAttribute(
      "data-draw",
      "0:shiny"
    );
    await screen.findByRole("link", { name: "POKéMON" });
    expect(payload.fetchBestDecks).toHaveBeenCalledWith(DEFAULT_WINDOW);
  });
});
