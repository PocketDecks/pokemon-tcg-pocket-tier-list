/** Rendered copy, CTA, locale, RNG and leader coverage for the adblocker
 * notice, with the probe mocked so each test controls `blocked` directly.
 * The probe/gate behaviour itself lives in AdBlockerNotice.test.tsx. */
import type { ReactElement } from "react";
import { Link, MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdBlockerNotice from "../AdBlockerNotice";
import { DRAW_BOUNDS, resetPageDraw } from "../../ads/adblock-draw";
import i18n from "../../i18n";
import type { PipelinePartialDeck } from "../../types/pipeline-data";
import { requireUint32Array } from "../../test-utils/crypto";
import en from "../../locales/en_translation.json";
import ja from "../../locales/ja_translation.json";
import de from "../../locales/de_translation.json";
import es from "../../locales/es_translation.json";
import fr from "../../locales/fr_translation.json";
import itLocale from "../../locales/it_translation.json";
import ko from "../../locales/ko_translation.json";
import pt from "../../locales/pt_translation.json";
import ro from "../../locales/ro_translation.json";
import zhCN from "../../locales/zh-CN_translation.json";
import zhTW from "../../locales/zh-TW_translation.json";

const noop = () => {};

const state = vi.hoisted(() => ({
  useReal: true,
  blocked: true,
  window: "20d",
  setWindow: () => {},
}));

vi.mock("../../ads/useAdsState", () => ({
  __esModule: true,
  default: () => ({
    useReal: state.useReal,
    showAds: state.useReal,
    resolved: true,
    reserved: state.useReal,
  }),
}));

vi.mock("../../ads/useAdBlocked", () => ({
  __esModule: true,
  default: vi.fn((enabled: boolean) => enabled && state.blocked),
}));

vi.mock("../../app/use-is-premium", () => ({ 
  useAccountState: () => "supporter",
  windowAllowedForAccount: (_a: string, w: string) => w === "30d",
__esModule: true, default: () => false }));

// the component imports the hook from ../contexts/meta-window-state;
// mocking the app/ re-export leaves the real hook in place, so the "10d"
// cases would silently run on the default window
vi.mock("../../contexts/meta-window-state", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../contexts/meta-window-state")>();
  return {
    ...actual,
    useMetaWindow: () => ({ window: state.window, setWindow: state.setWindow }),
  };
});

const decks = vi.hoisted(() => ({ current: [] as unknown[] }));

vi.mock("../../app/deck-payload", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../app/deck-payload")>();
  return {
    ...actual,
    fetchBestDecks: vi.fn(() => Promise.resolve(decks.current)),
  };
});

vi.mock("../../app/premium-data", () => ({
  __esModule: true,
  loadPremiumArtefact: vi.fn(),
  PremiumAccessError: class PremiumAccessError extends Error {},
}));

interface AdBlockCopy {
  [key: string]: string;
}

const LOCALES = {
  en, de, es, fr, it: itLocale, ja, ko, pt, ro, "zh-CN": zhCN, "zh-TW": zhTW,
};

const strip = (value: string): string =>
  value.replaceAll(/<\/?em>/g, "").replaceAll(/<0>|<\/0>/g, "").replaceAll(/<\/?link>/g, "");

let queryClient: QueryClient;

const DEFAULT_FEED_KEY = ["decks", "30d"] as const;

const mount = (ui: ReactElement) =>
  render(
    <MemoryRouter initialEntries={["/en"]}>
      <QueryClientProvider client={queryClient}>
        {ui}
      </QueryClientProvider>
    </MemoryRouter>
  );

const forceDraw = (message: number, ctaValue: number) => {
  resetPageDraw();
  let call = 0;
  vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((array) => {
    const view = requireUint32Array(array);
    view.set([call++ === 0 ? message : ctaValue]);
    return view;
  });
};

const renderNotice = async (locale = "en", { expectNotice = true }: { expectNotice?: boolean } = {}) => {
  await i18n.changeLanguage(locale);
  if (!i18n.isInitialized) await i18n.init();
  await i18n.loadNamespaces("translation");
  queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  const view = mount(<AdBlockerNotice />);
  await waitFor(() => expect((screen.queryByTestId("adblock-notice") !== null) === expectNotice).toBe(true));
  return view;
};

const leaderDeck = (
  name: string,
  percentOfGames: number,
  extra: { powerScore?: number; popularity?: number; metaScore?: number } = {}
): PipelinePartialDeck => ({
  name,
  lists: [{ cards: ["2:c1-010"], score: 1, strength: 1 }],
  popularity: extra.popularity ?? 10,
  percentOfGames,
  score: percentOfGames,
  expectedWinRate: 0.5,
  fieldCoverage: 1,
  powerScore: extra.powerScore ?? null,
  freqScore: extra.popularity ?? 10,
  metaScore: extra.metaScore ?? extra.powerScore ?? null,
});

beforeEach(() => {
  vi.clearAllMocks();
  state.useReal = true;
  state.blocked = true;
  state.window = "20d";
  state.setWindow = () => {};
  decks.current = [];
  queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
});

afterEach(() => {
  vi.restoreAllMocks();
  resetPageDraw();
  cleanup();
});

describe("adblocker notice messages and CTAs", () => {
  const enAdblocker = en.adblocker as Record<string, string>;
  const jaAdblocker = ja.adblocker as Record<string, string>;

  it("renders each of the four messages with its forced draw", async () => {
    for (const [index, message] of [enAdblocker.message0, enAdblocker.message1, enAdblocker.message2, enAdblocker.message3].entries()) {
      forceDraw(index, DRAW_BOUNDS.kofi[0]); // the kofi range: message and CTA draw independently
      const view = await renderNotice();
      expect(screen.getByTestId("adblock-notice").textContent).toContain(strip(message));
      view.unmount();
    }
  });

  it("renders the four CTA kinds independently of the message", async () => {
    forceDraw(0, DRAW_BOUNDS.share[0]);
    const view = await renderNotice();
    expect(screen.getByTestId("adblock-notice").textContent).toContain(strip(enAdblocker.ctaShare));
    view.unmount();

    forceDraw(1, DRAW_BOUNDS.kofi[1] - 1);
    const second = await renderNotice();
    const kofiLink = screen.getByTestId("adblock-notice").querySelector("a");
    expect(kofiLink?.getAttribute("href")).toBe("https://ko-fi.com/dalin");
    expect(kofiLink?.textContent).toBe("ko-fi donation page");
    second.unmount();

    forceDraw(2, DRAW_BOUNDS.placeholder1[0]);
    const third = await renderNotice();
    expect(screen.getByTestId("adblock-notice").textContent).toContain(strip(enAdblocker.ctaPlaceholder1));
    third.unmount();

    forceDraw(3, DRAW_BOUNDS.placeholder2[0]);
    const fourth = await renderNotice();
    expect(screen.getByTestId("adblock-notice").textContent).toContain(strip(enAdblocker.ctaPlaceholder2));
    fourth.unmount();
  });

  it("keeps the draw stable while the language changes: the same variants translate", async () => {
    forceDraw(0, DRAW_BOUNDS.placeholder1[0]);
    const view = await renderNotice("en");
    const notice = screen.getByTestId("adblock-notice");
    expect(notice.textContent).toContain(strip(enAdblocker.message0));
    await act(async () => {
      await i18n.changeLanguage("ja");
    });
    expect(notice.textContent).toContain(strip((ja.adblocker as Record<string, string>).message0));
    view.unmount();
  });

  it("localises every message and CTA in all 11 supported languages", () => {
    for (const [locale, bundle] of Object.entries(LOCALES)) {
      const adblocker: AdBlockCopy = bundle.adblocker;
      for (const key of [
        "message0", "message1", "message2", "message3",
        "ctaShare", "ctaKofi", "ctaPlaceholder1", "ctaPlaceholder2", "ctaShiny",
      ]) {
        expect(adblocker[key], `${locale}.${key}`).toBeTruthy();
      }
      // the supplied emphasis, emoji and display text survive every translation
      expect(adblocker.message2).toMatch(/<em>.+<\/em>/);
      expect(adblocker.message3).toMatch(/<em>.+<\/em>/);
      expect(adblocker.message0).toContain("🤷‍♀️");
      expect(adblocker.message1).toContain("🫡");
      expect(adblocker.ctaShiny).toContain("SHINY✨");
      expect(adblocker.ctaKofi).toMatch(/<link>.+<\/link>/);
      expect(adblocker.ctaPlaceholder2).toContain("# TODO");
    }
  });

  it("never leaves the English copy standing in a non-English bundle", () => {
    // a loader or build slip that swaps a bundle for English must fail here:
    // every localised field differs from the English value, deliberate shared
    // markers such as the SHINY✨ token aside
    const english: AdBlockCopy = LOCALES.en.adblocker;
    for (const [locale, bundle] of Object.entries(LOCALES)) {
      if (locale === "en") continue;
      const adblocker: AdBlockCopy = bundle.adblocker;
      for (const key of [
        "message0", "message1", "message2", "message3",
        "ctaShare", "ctaKofi", "ctaPlaceholder1", "ctaPlaceholder2", "ctaShiny",
      ]) {
        expect(adblocker[key], `${locale}.${key} must not copy the English value`).not.toBe(
          english[key]
        );
      }
    }
  });

  it("renders Japanese variants when the locale is ja", async () => {
    forceDraw(2, DRAW_BOUNDS.placeholder1[0]);
    await renderNotice("ja");
    expect(screen.getByTestId("adblock-notice").textContent).toContain(
      strip((ja.adblocker as Record<string, string>).message2)
    );
  });

  it("settles on the new route's draw in one commit without spending a second draw", async () => {
    const pairs = [
      [0, DRAW_BOUNDS.kofi[0]],
      [1, DRAW_BOUNDS.share[0]],
    ];
    let call = 0;
    vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((array) => {
      const [message, cta] = pairs[Math.min(Math.floor(call / 2), pairs.length - 1)];
      const view = requireUint32Array(array);
      view.set([call % 2 === 0 ? message : cta]);
      call += 1;
      return view;
    });
    await i18n.changeLanguage("en");
    if (!i18n.isInitialized) await i18n.init();
    await i18n.loadNamespaces("translation");
    render(
      <MemoryRouter initialEntries={["/deck/mega-charizard-y-ex-b1a-014&charizard-c1-018/"]}>
        <QueryClientProvider client={queryClient}>
          <div>
            <AdBlockerNotice />
            <Link to="/tier-list/">to the tier list</Link>
          </div>
        </QueryClientProvider>
      </MemoryRouter>
    );
    await screen.findByTestId("adblock-notice");
    expect(screen.getByTestId("adblock-notice").getAttribute("data-draw")).toBe("0:kofi");
    expect(call).toBe(2);
    fireEvent.click(screen.getByText("to the tier list"));
    await waitFor(() => expect(screen.getByTestId("adblock-notice").getAttribute("data-draw")).toBe("1:share"));
    // the redraw happens in the commit, so the route change spends exactly one
    // draw and the settled copy is the new route's alone
    expect(call).toBe(4);
    const notice = screen.getByTestId("adblock-notice");
    expect(notice.textContent).toContain(strip(enAdblocker.ctaShare));
    expect(notice.textContent).not.toContain(strip(enAdblocker.ctaKofi));
    expect(notice.textContent).toContain(strip(enAdblocker.message1));
  });

  it("draws once per route and keeps the settled variant through a language prefix change", async () => {
    // three draws are available: the visit's first route, the route it moves
    // to, and a third that only a stray redraw could reach
    const pairs = [
      [0, DRAW_BOUNDS.kofi[0]],
      [1, DRAW_BOUNDS.share[0]],
      [2, DRAW_BOUNDS.placeholder1[0]],
    ];
    let call = 0;
    vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((array) => {
      const [message, cta] = pairs[Math.min(Math.floor(call / 2), pairs.length - 1)];
      const view = requireUint32Array(array);
      view.set([call % 2 === 0 ? message : cta]);
      call += 1;
      return view;
    });
    await i18n.changeLanguage("en");
    if (!i18n.isInitialized) await i18n.init();
    await i18n.loadNamespaces("translation");
    render(
      <MemoryRouter initialEntries={["/deck/mega-charizard-y-ex-b1a-014&charizard-c1-018/"]}>
        <QueryClientProvider client={queryClient}>
          <div>
            <AdBlockerNotice />
            <Link to="/tier-list/">to the tier list</Link>
            <Link to="/ja/tier-list/">日本語</Link>
          </div>
        </QueryClientProvider>
      </MemoryRouter>
    );
    const notice = await screen.findByTestId("adblock-notice");
    expect(notice.textContent).toContain(strip(enAdblocker.message0));
    expect(notice.querySelector("a")?.textContent).toBe("ko-fi donation page");
    expect(notice.getAttribute("data-draw")).toBe("0:kofi");
    // real routing to another page is a new draw, and the settled notice agrees
    // with it: the visible variant is the one the visit just produced
    fireEvent.click(screen.getByText("to the tier list"));
    await waitFor(() => expect(screen.getByTestId("adblock-notice").getAttribute("data-draw")).toBe("1:share"));
    expect(screen.getByTestId("adblock-notice").textContent).toContain(strip(enAdblocker.message1));
    expect(screen.getByTestId("adblock-notice").textContent).toContain(strip(enAdblocker.ctaShare));
    // the locale prefix is not a route change: the same visit keeps its variant
    fireEvent.click(screen.getByText("日本語"));
    await screen.findByText("to the tier list");
    expect(screen.getByTestId("adblock-notice").getAttribute("data-draw")).toBe("1:share");
    // four random calls: two draws, one for each route, and no third for the prefix
    expect(call).toBe(4);
    // and the retained variant is the copy the reader sees in the new language
    await act(async () => {
      await i18n.changeLanguage("ja");
    });
    const translated = screen.getByTestId("adblock-notice");
    expect(translated.getAttribute("data-draw")).toBe("1:share");
    expect(translated.textContent).toContain(strip(jaAdblocker.message1));
    expect(translated.textContent).toContain(strip(jaAdblocker.ctaShare));
    expect(translated.textContent).not.toContain(strip(jaAdblocker.message0));
    expect(translated.textContent).not.toContain(strip(jaAdblocker.message2));
    expect(translated.textContent).not.toContain(strip(jaAdblocker.ctaKofi));
  });

  it("renders the shiny encounter line with a translated call to action in every non-English locale", async () => {
    // the shiny draw always renders the wild-encounter line: each changed
    // locale must show its own translated wording, keep the SHINY✨ marker,
    // and never fall back to the English CALL-TO-ACTION filler; the English
    // copy itself keeps the parody term untouched
    for (const [locale, bundle] of Object.entries(LOCALES)) {
      forceDraw(0, DRAW_BOUNDS.shiny[0]);
      await renderNotice(locale);
      const notice = screen.getByTestId("adblock-notice");
      const shiny = strip(bundle.adblocker.ctaShiny);
      expect(notice.textContent, `${locale} renders its shiny line`).toContain(shiny);
      expect(notice.textContent, `${locale} keeps the marker`).toContain("SHINY✨");
      if (locale !== "en") {
        expect(notice.textContent, `${locale} translated the parody term`).not.toContain("CALL-TO-ACTION");
      }
      cleanup();
    }
    await i18n.changeLanguage("en");
  });

  it("renders nothing when the probe has not flagged", async () => {
    state.blocked = false;
    await renderNotice("en", { expectNotice: false });
  });

  it("renders nothing when the ads layer is off", async () => {
    state.useReal = false;
    await renderNotice("en", { expectNotice: false });
  });

  it("fetches no feed while the draw is not shiny", async () => {
    // the ranking is only needed for the shiny CTA: a share visit must not
    // request the default feed at all, even on a cold 10d window
    state.window = "10d";
    decks.current = [
      leaderDeck("gengar-ex-c1-010", 0.6, { powerScore: 40 }),
      leaderDeck("alt-deck-a1-004", 0.2, { powerScore: 20 }),
    ];
    forceDraw(1, DRAW_BOUNDS.share[0]); // share, not shiny
    const { fetchBestDecks } = await import("../../app/deck-payload");
    const view = await renderNotice("en");
    expect(fetchBestDecks).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: "POKéMON" })).toBeNull();
    await act(async () => {
      await new Promise((resolve) => { setTimeout(resolve, 100); });
    });
    expect(fetchBestDecks).not.toHaveBeenCalled();
    expect(screen.getByTestId("adblock-notice")).toBeTruthy();
    view.unmount();
  });
});

describe("shiny actions", () => {
  it("offers FIGHT, BAG, POKéMON and RUN, with POKéMON on the live public leader", async () => {
    // every wrong selection rule lands on a different deck: the meta score
    // leader, the share leader, the popularity leader and the first raw entry
    // all differ from the power-score leader, so a two-candidate fixture
    // could hide several of those faults behind one disagreement
    decks.current = [
      leaderDeck("share-leader-a1-004", 0.9, { powerScore: 70, metaScore: 60, popularity: 10 }),
      leaderDeck("meta-leader-b2-005", 0.5, { powerScore: 80, metaScore: 100, popularity: 100 }),
      leaderDeck("power-leader-c1-010", 0.1, { powerScore: 100, metaScore: 50, popularity: 10 }),
    ];
    forceDraw(1, DRAW_BOUNDS.shiny[0]); // shiny
    await renderNotice("en");
    await waitFor(() => expect(screen.getByRole("link", { name: "POKéMON" })).toBeTruthy());
    expect(screen.getByRole("link", { name: "FIGHT" }).getAttribute("href")).toBe("/tier-list/");
    expect(screen.getByRole("link", { name: "BAG" }).getAttribute("href")).toBe("/expansion-list/");
    // the leader is the power-score leader of the public default feed, not the
    // first raw entry, which this fixture puts first
    expect(screen.getByRole("link", { name: "POKéMON" }).getAttribute("href")).toBe("/deck/power-leader-c1-010/");
    expect(screen.getByTestId("adblock-run").textContent).toBe("RUN");
  });

  it("keeps the other actions usable and invents no target while the ranking request is held", async () => {
    forceDraw(1, 0);
    // the request is held open so the assertions run against the pending
    // state, not against a feed that has already resolved
    const { fetchBestDecks } = await import("../../app/deck-payload");
    let releaseRanking: (value: PipelinePartialDeck[]) => void = noop;
    const pending = new Promise<PipelinePartialDeck[]>((resolve) => {
      releaseRanking = resolve;
    });
    const ranking = [
      leaderDeck("share-leader-a1-004", 0.9, { powerScore: 70, metaScore: 60, popularity: 10 }),
      leaderDeck("meta-leader-b2-005", 0.5, { powerScore: 80, metaScore: 100, popularity: 100 }),
      leaderDeck("power-leader-c1-010", 0.1, { powerScore: 100, metaScore: 50, popularity: 10 }),
    ];
    decks.current = ranking;
    vi.mocked(fetchBestDecks).mockImplementationOnce(() => pending);
    await renderNotice("en");
    expect(screen.getByRole("link", { name: "FIGHT" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "BAG" })).toBeTruthy();
    expect(screen.getByTestId("adblock-run").textContent).toBe("RUN");
    expect(screen.queryByRole("link", { name: "POKéMON" })).toBeNull();
    // the held request resolves: the POKéMON target is the feed's own leader
    await act(async () => {
      releaseRanking(ranking);
    });
    await waitFor(() => expect(screen.getByRole("link", { name: "POKéMON" })).toBeTruthy());
    expect(screen.getByRole("link", { name: "POKéMON" }).getAttribute("href")).toBe(
      "/deck/power-leader-c1-010/"
    );
  });

  it("omits POKéMON when no feed deck is ranked, keeping the other buttons", async () => {
    // a controlled feed failure: every deck lacks a Power score, so the
    // ranking has no leader to point at and the button must disappear rather
    // than name an arbitrary deck. The ids are real, so an unranked fallback
    // would render a POKéMON link and fail this assertion
    decks.current = [leaderDeck("gengar-ex-c1-010", 0.6), leaderDeck("darkrai-ex-a2-110", 0.5)];
    forceDraw(1, DRAW_BOUNDS.shiny[0]);
    await renderNotice("en");
    await waitFor(() => expect(screen.getByRole("link", { name: "FIGHT" })).toBeTruthy());
    expect(screen.queryByRole("link", { name: "POKéMON" })).toBeNull();
    expect(screen.getByRole("link", { name: "BAG" }).getAttribute("href")).toBe("/expansion-list/");
    expect(screen.getByTestId("adblock-run").textContent).toBe("RUN");
  });

  it("follows a data change on the same mounted notice: the POKéMON target is the new live leader", async () => {
    decks.current = [leaderDeck("gengar-ex-c1-010", 0.6, { powerScore: 40 })];
    forceDraw(1, 0);
    await renderNotice("en");
    await waitFor(() => expect(screen.getByRole("link", { name: "POKéMON" })).toBeTruthy());
    expect(screen.getByRole("link", { name: "POKéMON" }).getAttribute("href")).toBe("/deck/gengar-ex-c1-010/");
    // the feed changes while the SAME notice stays mounted: the shared query
    // key refetches and the rendered target must follow without a remount
    decks.current = [leaderDeck("new-leader-a1-004", 0.9, { powerScore: 90 })];
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: DEFAULT_FEED_KEY });
    });
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "POKéMON" }).getAttribute("href")).toBe("/deck/new-leader-a1-004/")
    );
  });

  it("reloads the page only on deliberate RUN activation", async () => {
    const reload = vi.fn();
    Object.defineProperty(window, "location", { value: { reload }, writable: true });
    forceDraw(1, 0);
    await renderNotice("en");
    await userEvent.setup().click(screen.getByTestId("adblock-run"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("fetches the public default feed on a cold 10d shiny visit and exposes POKéMON", async () => {
    state.window = "10d";
    decks.current = [
      leaderDeck("gengar-ex-c1-010", 0.6, { powerScore: 40 }),
      leaderDeck("alt-deck-a1-004", 0.2, { powerScore: 20 }),
    ];
    forceDraw(1, DRAW_BOUNDS.shiny[0]);
    await renderNotice("en");
    await waitFor(() => expect(screen.getByRole("link", { name: "POKéMON" })).toBeTruthy());
    // the ranking request is the public default window, never the visitor's
    const { fetchBestDecks } = await import("../../app/deck-payload");
    expect(fetchBestDecks).toHaveBeenCalledWith("30d");
    expect(screen.getByRole("link", { name: "POKéMON" }).getAttribute("href")).toBe("/deck/gengar-ex-c1-010/");
  });

  it("invents no POKéMON destination while the 10d feed is pending or empty", async () => {
    state.window = "10d";
    decks.current = [];
    forceDraw(1, DRAW_BOUNDS.shiny[0]);
    await renderNotice("en");
    // the mocked hook is the one the component reads, so this case really runs
    // on 10d; the ranking still comes from the public default feed
    const { fetchBestDecks } = await import("../../app/deck-payload");
    await waitFor(() => expect(fetchBestDecks).toHaveBeenCalledWith("30d"));
    expect(vi.mocked(fetchBestDecks).mock.calls.some(([window]) => window === "10d")).toBe(false);
    expect(screen.getByRole("link", { name: "FIGHT" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "BAG" })).toBeTruthy();
    expect(screen.getByTestId("adblock-run")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("link", { name: "POKéMON" })).toBeNull());
  });

  it("draws a different notice after RUN reloads the page", async () => {
    // RUN is a real reload, so the test has to activate RUN on the notice and
    // then read the notice the reload produces. jsdom cannot reload, so the
    // reload is the module reset plus a fresh mount — the same state a real
    // reload leaves behind — and the variant is asserted on both sides.
    // RUN only exists on the shiny draw, so the first visit has to be shiny
    forceDraw(1, DRAW_BOUNDS.shiny[0]);
    const first = await renderNotice("en");
    expect(screen.getByTestId("adblock-notice").getAttribute("data-draw")).toBe("1:shiny");
    let reloads = 0;
    Object.defineProperty(window, "location", {
      value: { reload: () => { reloads += 1; } },
      writable: true,
    });
    await userEvent.setup().click(screen.getByTestId("adblock-run"));
    expect(reloads).toBe(1);
    first.unmount();
    // the refresh is a new page visit: the module draw is empty again
    resetPageDraw();
    let call = 0;
    vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((array) => {
      const view = requireUint32Array(array);
      view.set([call++ === 0 ? 3 : DRAW_BOUNDS.share[0]]);
      return view;
    });
    await renderNotice("en");
    const after = screen.getByTestId("adblock-notice");
    expect(after.getAttribute("data-draw")).toBe("3:share");
    expect(after.textContent).toContain(strip((en.adblocker as Record<string, string>).ctaShare));
  });
});

describe("no new analytics or premium-data requests", () => {
  it("reads only the shared public default feed", async () => {
    const { loadPremiumArtefact } = await import("../../app/premium-data");
    decks.current = [leaderDeck("gengar-ex-c1-010", 0.5)];
    forceDraw(0, 0);
    await renderNotice("en");
    expect(loadPremiumArtefact).not.toHaveBeenCalled();
  });
});
