/**
 * The deck route still renders the production-published article: with an empty
 * registry, PilotGuideSection loads the content module lazily and shows the
 * full write-up once it arrives.
 */

import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { I18nextProvider } from "react-i18next";
import PilotGuideSection from "../PilotGuideSection";
import i18n from "../../../i18n";

const renderSection = () =>
  render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={["/deck/mega-charizard-y-ex-b1a-014&charizard-c1-018/"]}>
        <PilotGuideSection deckId="mega-charizard-y-ex-b1a-014&charizard-c1-018" />
      </MemoryRouter>
    </I18nextProvider>
  );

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
});
