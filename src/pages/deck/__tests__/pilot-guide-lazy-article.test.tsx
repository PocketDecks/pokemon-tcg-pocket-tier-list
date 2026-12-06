/**
 * The deck route still renders the production-published article: with an
 * empty registry, PilotGuideSection loads the content module lazily and
 * shows the full write-up once it arrives. The lazy path re-checks the
 * publication contract on the loaded record, so a listed key paired with an
 * unapproved, invalid, wrong-deck or wrong-locale record never publishes.
 */

import { describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { I18nextProvider } from "react-i18next";
import PilotGuideSection from "../PilotGuideSection";
import i18n from "../../../i18n";
import { publishedPilotGuides } from "../../../content/pilot-guides";
import type { PilotGuideRecord } from "../../../app/pilot-guide-contract";

const CHARIZARD_DECK = "mega-charizard-y-ex-b1a-014&charizard-c1-018";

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

const patchRecord = (key: string, mutate: (record: PilotGuideRecord) => PilotGuideRecord) => {
  const original = publishedPilotGuides[key];
  publishedPilotGuides[key] = mutate(original);
  return () => {
    publishedPilotGuides[key] = original;
  };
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
    vi.resetModules();
    await i18n.changeLanguage("en");
    const restore = patchRecord(`${CHARIZARD_DECK}::en`, (record) => ({ ...record, approved: false }));
    try {
      renderSection();
      await waitFor(() => expect(screen.queryByTestId("pilot-guide")).toBeNull());
    } finally {
      restore();
    }
  });

  it("does not publish a record carrying another deck or locale under the listed key", async () => {
    vi.resetModules();
    await i18n.changeLanguage("en");
    const restoreDeck = patchRecord(`${CHARIZARD_DECK}::en`, (record) => ({
      ...record,
      deckId: "lucario-b2a-007&rampardos-a1-091",
    }));
    try {
      renderSection();
      await waitFor(() => expect(screen.queryByTestId("pilot-guide")).toBeNull());
    } finally {
      restoreDeck();
    }
    const restoreLocale = patchRecord(`${CHARIZARD_DECK}::en`, (record) => ({
      ...record,
      locale: "ja",
    }));
    try {
      renderSection();
      await waitFor(() => expect(screen.queryByTestId("pilot-guide")).toBeNull());
    } finally {
      restoreLocale();
    }
  });

  it("does not publish an invalid record under the listed key", async () => {
    vi.resetModules();
    await i18n.changeLanguage("en");
    // the contract rejects a record with an unreviewed date window
    const restore = patchRecord(`${CHARIZARD_DECK}::en`, (record) => ({
      ...record,
      dataVersion: "",
    }));
    try {
      renderSection();
      await waitFor(() => expect(screen.queryByTestId("pilot-guide")).toBeNull());
    } finally {
      restore();
    }
  });
});
