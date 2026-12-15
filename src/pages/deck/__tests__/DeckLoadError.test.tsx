import { beforeAll, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import i18n from "../../../i18n";
import DeckLoadError from "../DeckLoadError";
import { MetaWindowProvider } from "../../../contexts/MetaWindowContext";

const renderError = (path = "/deck/x-a1-001?window=20d") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <MetaWindowProvider initialWindow="20d">
        <DeckLoadError />
      </MetaWindowProvider>
    </MemoryRouter>
  );

beforeAll(async () => {
  await i18n.changeLanguage("en");
});

describe("DeckLoadError", () => {
  it("names the window and keeps the window switch reachable", () => {
    renderError();

    expect(
      screen.getByText("Deck data is unavailable for the 20d window right now. Try another window above.")
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /30d/ })).toBeInTheDocument();
  });
});
