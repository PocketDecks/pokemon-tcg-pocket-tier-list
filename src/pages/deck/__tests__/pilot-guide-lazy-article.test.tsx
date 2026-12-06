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
import { PilotGuideProvider, usePublishedGuideRecord } from "../../../app/pilot-guide-store";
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
      await new Promise((resolve) => setTimeout(resolve, 50));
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
    // the published deck-guide heading comes from the article payload itself
    await waitFor(() => expect(screen.getByTestId("pilot-guide-heading")).toBeTruthy());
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
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(publishedPilotGuides[KEY].approved).toBe(true);
    expect(screen.queryByTestId("pilot-guide")).toBeNull();
  });

  it("never renders another locale's article while the payload loads", async () => {
    await i18n.changeLanguage("en");
    const seen: (string | null)[] = [];
    const Probe = ({ locale }: { locale: string }) => {
      const record = usePublishedGuideRecord(CHARIZARD_DECK, locale);
      seen.push(locale === "ja" ? (record ? record.locale : null) : null);
      return null;
    };
    const view = render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[`/deck/${CHARIZARD_DECK}/`]}>
          <Probe locale="en" />
        </MemoryRouter>
      </I18nextProvider>
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    seen.length = 0;
    view.rerender(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[`/deck/${CHARIZARD_DECK}/`]}>
          <Probe locale="ja" />
        </MemoryRouter>
      </I18nextProvider>
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(seen.filter((locale) => locale !== null)).toEqual([]);
  });
});
