/**
 * The deck route still renders the production-published article: with an
 * empty registry, PilotGuideSection loads the content module lazily and
 * shows the full write-up once it arrives. The lazy path re-checks the
 * publication contract on the loaded record, so a listed key paired with an
 * unapproved, invalid, wrong-deck or wrong-locale record never publishes.
 */

import { describe, expect, it } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { I18nextProvider } from "react-i18next";
import PilotGuideSection from "../PilotGuideSection";
import i18n from "../../../i18n";
import { publishedPilotGuides } from "../../../content/pilot-guides";
import { publishedGuideKeys } from "../../../content/pilot-guide-manifest";
import { isPublished } from "../../../app/pilot-guide-contract";
import { PilotGuideProvider } from "../../../app/pilot-guide-store";
import type { PilotGuideRecord } from "../../../app/pilot-guide-contract";

const CHARIZARD_DECK = "mega-charizard-y-ex-b1a-014&charizard-c1-018";
const KEY = `${CHARIZARD_DECK}::en`;

const renderSection = (deckId: string = CHARIZARD_DECK) => {
  cleanup();
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[`/deck/${deckId}/`]}>
        <PilotGuideSection deckId={deckId} />
      </MemoryRouter>
    </I18nextProvider>
  );
};

/** The article body, not the fallback heading: the heading renders for a
 * list-only record too, so only content from the payload's blocks proves the
 * article arrived. These strings are copied from the block text, so an article
 * whose body is dropped fails while its heading still shows. */
const BODY_MARKERS = [
  "Flame Patch does not synergise with Flame Aura at all",
  "Blue's Provocation drags the hurt one Active",
  "Crimson Dive's recoil leaves the Mega at 170",
];

const expectArticleBody = async (): Promise<void> => {
  await waitFor(() => expect(screen.getByTestId("pilot-guide-article-table")).toBeTruthy());
  // a role query, so replacing the table with a div that keeps the test id
  // fails here instead of passing on structure the reader cannot use
  expect(screen.getAllByRole("table").length).toBeGreaterThan(0);
  expect(screen.getAllByRole("columnheader").length).toBeGreaterThan(0);
  expect(screen.getAllByRole("cell").length).toBeGreaterThan(0);
  const article = screen.getByTestId("pilot-guide-article");
  const text = article.textContent ?? "";
  for (const marker of BODY_MARKERS) expect(text).toContain(marker);
  // the list-only layout is the other branch: a published article never shows it
  expect(screen.queryByTestId("pilot-guide-gameplan")).toBeNull();
};

const withRecord = async (
  mutate: (record: PilotGuideRecord) => PilotGuideRecord,
  assert: () => Promise<void>
): Promise<void> => {
  const original = publishedPilotGuides[KEY];
  const mutated = mutate(original);
  publishedPilotGuides[KEY] = mutated;
  try {
    const loaded = await import("../../../content/pilot-guides");
    expect(loaded.publishedPilotGuides[KEY], "the fixture must reach the module the section imports").toBe(mutated);
    renderSection();
    await act(async () => {
      await new Promise((resolve) => { setTimeout(resolve, 50); });
    });
    await assert();
  } finally {
    publishedPilotGuides[KEY] = original;
  }
};

const expectNoGuide = async (): Promise<void> => {
  expect(screen.queryByTestId("pilot-guide")).toBeNull();
};

describe("deck route loads the published article lazily", () => {
  it("renders the article after the lazy content import resolves", async () => {
    if (!i18n.isInitialized) await i18n.init();
    await i18n.loadNamespaces("translation");
    await i18n.changeLanguage("en");
    renderSection();
    await expectArticleBody();
    expect(screen.getByTestId("pilot-guide").getAttribute("data-locale")).toBe("en");
  });

  it("does not publish a listed record the contract rejects", async () => {
    await i18n.changeLanguage("en");
    await withRecord((record) => ({ ...record, approved: false }), expectNoGuide);
  });

  it("does not publish a record carrying another deck or locale under the listed key", async () => {
    await i18n.changeLanguage("en");
    await withRecord(
      (record) => ({ ...record, deckId: "lucario-b2a-007&rampardos-a1-091" }),
      expectNoGuide
    );
    await withRecord((record) => ({ ...record, locale: "ja" }), expectNoGuide);
  });

  it("does not publish an invalid record under the listed key", async () => {
    await i18n.changeLanguage("en");
    await withRecord((record) => ({ ...record, dataVersion: "" }), expectNoGuide);
  });

  it("shows no article when the registry rejects a listed key", async () => {
    await i18n.changeLanguage("en");
    const rejected: PilotGuideRecord = { ...publishedPilotGuides[KEY], approved: false };
    cleanup();
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[`/deck/${CHARIZARD_DECK}/`]}>
          <PilotGuideProvider records={{ [KEY]: rejected }}>
            <PilotGuideSection deckId={CHARIZARD_DECK} />
          </PilotGuideProvider>
        </MemoryRouter>
      </I18nextProvider>
    );
    await act(async () => {
      await new Promise((resolve) => { setTimeout(resolve, 200); });
    });
    expect(publishedPilotGuides[KEY].approved).toBe(true);
    expect(screen.queryByTestId("pilot-guide")).toBeNull();
  });

  it("keeps the English article rendered until the Japanese lookup resolves, then drops it", async () => {
    await i18n.changeLanguage("en");
    renderSection();
    // the English payload is on screen before the switch: without this the
    // later assertion would hold for a section that never loaded anything
    await expectArticleBody();
    await i18n.changeLanguage("ja");
    // ja publishes no guide for this deck, so no section may remain — and the
    // English article must not survive the switch while that lookup is pending
    await waitFor(() => expect(screen.queryByTestId("pilot-guide")).toBeNull());
    expect(screen.queryByTestId("pilot-guide-article")).toBeNull();
  });

  it("does not load the article for a deck the manifest does not list", async () => {
    await i18n.changeLanguage("en");
    const unlisted = "hoopa-ex-b4-103&mega-absol-ex-b1-151";
    const unlistedKey = `${unlisted}::en`;
    // a valid record under a key the manifest never lists: the guard skips the
    // import for that key, so the record cannot reach the page even though it
    // passes the publication contract
    expect(publishedGuideKeys.some((entry) => entry.deckId === unlisted)).toBe(false);
    publishedPilotGuides[unlistedKey] = { ...publishedPilotGuides[KEY], deckId: unlisted };
    try {
      expect(isPublished(publishedPilotGuides[unlistedKey])).toBe(true);
      renderSection(unlisted);
      await act(async () => {
        await new Promise((resolve) => { setTimeout(resolve, 300); });
      });
      expect(screen.queryByTestId("pilot-guide")).toBeNull();
      expect(screen.queryByTestId("pilot-guide-article")).toBeNull();
    } finally {
      delete publishedPilotGuides[unlistedKey];
    }
  });
});
