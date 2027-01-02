import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Link, MemoryRouter } from "react-router";
import { DecksProvider } from "../DecksContext";
import { MetaWindowProvider } from "../MetaWindowContext";
import rawCards from "../../app/__fixtures__/cards.json";

vi.mock("../../app/use-is-premium", () => ({
  useAccountState: () => "guest",
  windowAllowedForAccount: (_account: string, window: string) => window === "30d",
  __esModule: true,
  default: () => false,
}));

vi.mock("../../app/use-expansions", () => ({
  __esModule: true,
  default: () => [],
}));

const jsonResponse = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body)));

const decks = [
  {
    name: "venusaur-a1-004&bulbasaur-a1-001",
    lists: [{ cards: ["2:a1-004", "1:a1-219"], score: 10, strength: 5 }],
    percentOfGames: 50,
    popularity: 100,
  },
];

let requestedUrls: string[];

const renderAt = (initialEntry: string) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false, retryDelay: 0 } },
        })
      }
    >
      <MemoryRouter initialEntries={[initialEntry]}>
        <MetaWindowProvider>
          <DecksProvider>
            <Link to="/tier-list/">tier list</Link>
          </DecksProvider>
        </MetaWindowProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

beforeEach(() => {
  requestedUrls = [];
  vi.spyOn(global, "fetch").mockImplementation((input) => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.includes("best-decks")) return jsonResponse(decks);
    if (url.includes("meta-share")) return jsonResponse({ decks: [] });
    return jsonResponse(rawCards);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("privacy route feed isolation", () => {
  it("does not fetch the ranking feeds on /privacy/", async () => {
    renderAt("/privacy/");

    await waitFor(() => {
      expect(requestedUrls.some((url) => url.includes("best-decks"))).toBe(false);
      expect(requestedUrls.some((url) => url.includes("meta-share"))).toBe(false);
    });
    // Give any queued fetch a chance to land before asserting absence.
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(requestedUrls.filter((url) => url.includes("best-decks"))).toEqual([]);
    expect(requestedUrls.filter((url) => url.includes("meta-share"))).toEqual([]);
  });

  it("fetches the ranking feeds after navigating from privacy to the tier list", async () => {
    const user = userEvent.setup();
    renderAt("/privacy/");
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(requestedUrls.filter((url) => url.includes("best-decks"))).toEqual([]);

    await user.click(screen.getByRole("link", { name: "tier list" }));

    await waitFor(() => {
      expect(requestedUrls).toContain("/data/best-decks.json");
      expect(requestedUrls).toContain("/data/meta-share.json");
    });
  });
});
