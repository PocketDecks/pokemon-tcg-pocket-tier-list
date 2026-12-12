import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "../../i18n";
import ShareDeckOverview from "../ShareDeckOverview";

vi.mock("qrcode.react", () => ({
  QRCodeCanvas: () => <canvas aria-hidden="true" />,
}));

const model = {
  deckName: "Hoopa ex / Mega Absol ex",
  tierLabel: "A",
  tierColour: "#FFBF7E",
  winRate: 0.58,
  metaShare: 0.092,
  games: 604,
  cards: [
    { name: "Hoopa ex", count: 2, image: "https://cdn/cards/b4-103.webp" },
    { name: "Mega Absol ex", count: 1, image: "https://cdn/cards/b4-105.webp" },
  ],
  alternatives: [{ removed: "Cyrus", added: "Sabrina" }],
  strong: [{ name: "Entei ex / Charizard", winRate: 0.66 }],
  weak: [{ name: "Miraidon ex / Magnezone", winRate: 0.34 }],
};

describe("ShareDeckOverview", () => {
  beforeAll(async () => {
    await i18n.init();
    await i18n.changeLanguage("en");
    await i18n.loadNamespaces("translation");
  });

  it("opens the overview dialog from the share button", async () => {
    render(<ShareDeckOverview model={model} deckName="hoopa-ex" deckCode="AAQAAAoAAAoAACgAACgBAg==" />);

    await userEvent.click(screen.getByRole("button", { name: "Share deck image" }));

    const dialog = screen.getByRole("dialog", { name: "Deck overview" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download image" })).toBeInTheDocument();
  });

  it("contains Tab inside the dialog and restores the trigger on Escape", async () => {
    const user = userEvent.setup();
    render(<ShareDeckOverview model={model} deckName="hoopa-ex" deckCode={null} />);

    const trigger = screen.getByRole("button", { name: "Share deck image" });
    await user.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Deck overview" });
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("closes the dialog with the close button", async () => {
    render(<ShareDeckOverview model={model} deckName="hoopa-ex" deckCode={null} />);

    await userEvent.click(screen.getByRole("button", { name: "Share deck image" }));
    await userEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
