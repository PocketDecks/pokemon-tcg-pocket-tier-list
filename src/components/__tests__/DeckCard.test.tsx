import userEvent from "@testing-library/user-event";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import DeckCard from "../DeckCard";
import type { FullDeckType } from "../../contexts/DecksContext";
import type { MetaShareEntry } from "../../types/pipeline-data";
import { settleAllNewShares } from "../../app/meta-share-window";

const stubRects = (tileTop: number, bubbleHeight: number) => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this.getAttribute("aria-hidden") === "true" && this.textContent) {
        return rect({ width: 240, height: bubbleHeight });
      }
      return rect({ top: tileTop, left: 100, width: 200, height: 200, bottom: tileTop + 200 });
    });
  };
const hover = () => {
    render(
      <MemoryRouter>
        <DeckCard deck={deck} />
      </MemoryRouter>
    );
    const link = screen.getByRole("link", { name: "Card One" });
    fireEvent.mouseEnter(link);
    return link;
  };
const allNew = (name: string, share: number): MetaShareEntry => ({
    name,
    share,
    sharePrev: 0,
    delta: share,
    windowGames: 100,
    firstSeen: "2026-10-30",
    isNew: true,
  });
beforeAll(async () => {
  await i18n.changeLanguage("en");
});

const card = {
  id: "card-1",
  name: "Card One",
  rarity: "Common",
  pack: "Pack",
  type: "Basic",
  supertype: "Pokemon",
  health: 100,
  stage: "Basic",
  image: "/card.png",
  ex: false,
  set: "A1",
  deckBuilderNr: 1,
};

const deck: FullDeckType = {
  id: "deck-1",
  name: "Test Deck",
  lists: [{ cards: [card], score: 1, strength: 1, energyIds: [], deckCode: null }],
  bestList: { cards: [card], score: 1, strength: 1, energyIds: [], deckCode: null },
  score: 1,
  popularity: 1,
  strength: 1,
  expectedWinRate: 0.5,
  fieldCoverage: 0.5,
  powerScore: null,
  freqScore: 1,
  metaScore: null,
  percentOfGames: 0.5,

  iconPrimary: card,
  iconSecondary: null,
};

const metaShare: MetaShareEntry = {
  name: "Test Deck",
  share: 0.1,
  sharePrev: 0.0998517989051555,
  delta: 0.0001482010948445009,
  windowGames: 100,
  firstSeen: "2026-01-01",
  isNew: false,
};

const remoteImage =
  "https://raw.githubusercontent.com/chase-manning/pokemon-tcg-pocket-cards/refs/heads/main/images/webp/cards/b3/081.webp";

describe("DeckCard", () => {
  it("keeps the primary portrait resolution while allowing a smaller secondary source", () => {
    const { container } = render(
      <MemoryRouter>
        <DeckCard deck={{ ...deck, iconSecondary: card }} metaShare={metaShare} />
      </MemoryRouter>
    );
    const images = container.querySelectorAll("img");
    expect(images).toHaveLength(2);
    expect(images[0]).toHaveAttribute("sizes", "(max-width: 900px) 25vw, 25vw");
    expect(images[0].getAttribute("srcset")).toContain("183w");
    expect(images[1]).toHaveAttribute("sizes", "(max-width: 900px) calc((100vw - 88px) / 6), 25vw");
    expect(images[1].getAttribute("srcset")).toContain("96w");
  });

  it("shows no game count on the tile or in its accessible name", () => {
    render(
      <MemoryRouter>
        <DeckCard deck={deck} metaShare={metaShare} metaShareLabel="Meta share" />
      </MemoryRouter>
    );

    expect(screen.queryByTestId("deck-card-games-badge")).not.toBeInTheDocument();
    expect(screen.queryByText(/100 games/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Card One, Meta share 10.0%" })
    ).toBeInTheDocument();
  });

  it("uses the neutral share style and no trend arrow inside the dead-band", () => {
    render(
      <MemoryRouter>
        <DeckCard deck={deck} metaShare={metaShare} />
      </MemoryRouter>
    );

    const share = screen.getByText("10.0%");
    expect(share).not.toHaveTextContent("▲");
    expect(share).not.toHaveTextContent("▼");
  });

  it("shows the share without an arrow or a new badge when the entry has no movement", () => {
    const trimmed: MetaShareEntry = { name: "Test Deck", share: 0.1, windowGames: 100 };
    const { container } = render(
      <MemoryRouter>
        <DeckCard deck={deck} metaShare={trimmed} />
      </MemoryRouter>
    );

    expect(screen.getByText("10.0%")).toBeInTheDocument();
    expect(screen.queryByText("NEW")).not.toBeInTheDocument();
    expect(container.querySelector("svg")).toBeNull();
  });

  const pairDeck: FullDeckType = {
    ...deck,
    iconPrimary: { ...card, id: "card-2", name: "Mega Blaziken ex" },
    iconSecondary: { ...card, id: "card-3", name: "Greninja" },
  };

  it("names the deck and its share for assistive technology", () => {
    render(
      <MemoryRouter>
        <DeckCard deck={pairDeck} metaShare={metaShare} metaShareLabel="Meta share" />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("link", { name: "Mega Blaziken ex / Greninja, Meta share 10.0%" })
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("gives the primary link's image the full deck name as its alt text", () => {
    render(
      <MemoryRouter>
        <DeckCard deck={pairDeck} />
      </MemoryRouter>
    );

    const link = screen.getByRole("link", { name: "Mega Blaziken ex / Greninja" });
    expect(within(link).getByRole("img")).toHaveAttribute("alt", "Mega Blaziken ex / Greninja");
  });

  it("clears responsive sources on primary and secondary fallback", () => {
    const secondary = pairDeck.iconSecondary;
    if (!secondary) throw new Error("missing secondary icon");
    const primary = pairDeck.iconPrimary;
    if (!primary) throw new Error("missing primary icon");
    const remoteDeck: FullDeckType = {
      ...pairDeck,
      iconPrimary: { ...primary, name: "Primary", image: remoteImage },
      iconSecondary: { ...secondary, name: "Secondary", image: remoteImage },
    };
    render(
      <MemoryRouter>
        <DeckCard deck={remoteDeck} />
      </MemoryRouter>
    );

    const images = [screen.getByAltText("Primary / Secondary"), screen.getByAltText("Secondary")];
    images.forEach((image) => {
      expect(image).toHaveAttribute("srcset");
      expect(image).toHaveAttribute("sizes");
      fireEvent.error(image);
      expect(image).toHaveAttribute("src", remoteImage);
      expect(image).not.toHaveAttribute("srcset");
      expect(image).not.toHaveAttribute("sizes");
    });
  });

  it("uses separate observed thumbnail size hints for primary and secondary portraits", () => {
    render(
      <MemoryRouter>
        <DeckCard deck={pairDeck} />
      </MemoryRouter>
    );

    expect(screen.getByAltText("Mega Blaziken ex / Greninja")).toHaveAttribute(
      "sizes",
      "(max-width: 900px) 25vw, 25vw"
    );
    expect(screen.getByAltText("Greninja")).toHaveAttribute(
      "sizes",
      "(max-width: 900px) calc((100vw - 88px) / 6), 25vw"
    );
  });

  it("uses a conservative shared secondary fallback for fixed and height-derived callers", () => {
    render(
      <MemoryRouter>
        <DeckCard deck={pairDeck} />
      </MemoryRouter>
    );

    expect(screen.getByAltText("Greninja")).toHaveAttribute(
      "sizes",
      "(max-width: 900px) calc((100vw - 88px) / 6), 25vw"
    );
  });

  it("keeps desktop portraits adequate under browser zoom with viewport-relative fallbacks", () => {
    render(
      <MemoryRouter>
        <DeckCard deck={pairDeck} />
      </MemoryRouter>
    );

    expect(screen.getByAltText("Mega Blaziken ex / Greninja")).toHaveAttribute(
      "sizes",
      "(max-width: 900px) 25vw, 25vw"
    );
    expect(screen.getByAltText("Greninja")).toHaveAttribute(
      "sizes",
      "(max-width: 900px) calc((100vw - 88px) / 6), 25vw"
    );
  });

  it("uses the tier-list container width for the shared secondary portrait hint", () => {
    render(
      <MemoryRouter>
        <DeckCard deck={pairDeck} />
      </MemoryRouter>
    );

    expect(screen.getByAltText("Greninja")).toHaveAttribute(
      "sizes",
      "(max-width: 900px) calc((100vw - 88px) / 6), 25vw"
    );
  });

  it("uses the hero container size hints when the landing page supplies them", () => {
    render(
      <MemoryRouter>
        <DeckCard
          deck={pairDeck}
          primarySizes="(max-width: 900px) calc((100vw - 146px) / 4), 184px"
          secondarySizes="(max-width: 900px) calc((100vw - 146px) / 8), 96px"
        />
      </MemoryRouter>
    );

    expect(screen.getByAltText("Mega Blaziken ex / Greninja")).toHaveAttribute(
      "sizes",
      "(max-width: 900px) calc((100vw - 146px) / 4), 184px"
    );
    expect(screen.getByAltText("Greninja")).toHaveAttribute(
      "sizes",
      "(max-width: 900px) calc((100vw - 146px) / 8), 96px"
    );
  });

  it("sets lazy loading on both real portraits and keeps eager portraits eager", () => {
    const { container } = render(
      <MemoryRouter>
        <DeckCard deck={pairDeck} lazy />
        <DeckCard deck={{ ...pairDeck, id: "deck-2" }} />
      </MemoryRouter>
    );

    const images = container.querySelectorAll("img");
    expect(images).toHaveLength(4);
    expect([...images].map((image) => image.getAttribute("loading"))).toEqual([
      "lazy",
      "lazy",
      null,
      null,
    ]);
  });

  it("shows the full deck name while the tile is hovered", () => {
    render(
      <MemoryRouter>
        <DeckCard deck={pairDeck} />
      </MemoryRouter>
    );
    const link = screen.getByRole("link", { name: "Mega Blaziken ex / Greninja" });

    expect(screen.queryByText("Mega Blaziken ex / Greninja")).not.toBeInTheDocument();
    fireEvent.mouseEnter(link);
    expect(screen.getByText("Mega Blaziken ex / Greninja")).toBeInTheDocument();
    fireEvent.mouseLeave(link);
    expect(screen.queryByText("Mega Blaziken ex / Greninja")).not.toBeInTheDocument();
  });
});

const rect = (values: Partial<DOMRect>): DOMRect =>
  ({
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    bottom: 0,
    right: 0,
    x: 0,
    y: 0,
    toJSON: () => values,
    ...values,
  });

describe("DeckCard name label geometry", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });



  it("places the label above the tile and clamps it near the viewport top", () => {
    stubRects(15, 40);
    const link = hover();

    const nearTop = screen.getByText("Card One");
    expect(nearTop).toHaveStyle({ top: "12px" });

    fireEvent.mouseLeave(link);
    stubRects(500, 40);
    fireEvent.mouseEnter(link);

    const farDown = screen.getByText("Card One");
    expect(farDown).toHaveStyle({ top: "452px" });
  });

  it("keeps the label above the tile regardless of label height", () => {
    stubRects(15, 60);
    hover();

    expect(screen.getByText("Card One")).toHaveStyle({ top: "12px" });
  });

  it("hides the label when the page scrolls", () => {
    stubRects(15, 40);
    hover();

    expect(screen.getByText("Card One")).toBeInTheDocument();
    fireEvent.scroll(document);
    expect(screen.queryByText("Card One")).not.toBeInTheDocument();
  });
});
describe("DeckCard guide badge", () => {
  // earlier describes in this file leave their renders mounted
  beforeEach(() => {
    cleanup();
  });

  afterEach(() => {
    cleanup();
  });

  const pairDeck: FullDeckType = {
    ...deck,
    iconSecondary: { ...card, id: "card-3", name: "Greninja" },
  };

  it("shows the guide sign beside the share badge when a guide label is supplied", () => {
    render(
      <MemoryRouter>
        <DeckCard deck={pairDeck} metaShare={metaShare} metaShareLabel="Meta share" guideLabel="Guide available" />
      </MemoryRouter>
    );
    const badge = screen.getByTestId("deck-card-guide-badge");
    expect(badge.getAttribute("title")).toBe("Guide available");
    expect(badge.querySelector("svg")).toBeTruthy();
    // the rendered sign sits clear of the layout flow and never intercepts
    // the pointer: the tile beneath it stays the hit target
    expect(getComputedStyle(badge).position).toBe("absolute");
    expect(getComputedStyle(badge).pointerEvents).toBe("none");
    // the badge is not focusable, so the tile gains no extra tab stop
    expect(badge.getAttribute("tabindex")).toBeNull();
    expect(badge.querySelector("a, button")).toBeNull();
    // the share badge, the secondary art and the deck link stay intact, and
    // the guide availability rides the focused link's accessible name
    expect(screen.getByTitle("Meta share")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Card One / Greninja, Meta share 10.0%, Guide available" })
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    // the sign itself is never a tab stop
    expect(badge.hasAttribute("tabindex")).toBe(false);
  });

  it("keeps the guide sign out of the tab order under real traversal with secondary art", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <DeckCard deck={pairDeck} metaShare={metaShare} metaShareLabel="Meta share" guideLabel="Guide available" />
      </MemoryRouter>
    );
    const tile = screen.getByTestId("deck-card-tile");
    await user.tab();
    // the deck link is the card's only tab stop and it announces the guide
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Card One / Greninja, Meta share 10.0%, Guide available" }));
    await user.tab();
    // the next stop has left the whole tile: neither the secondary art nor the
    // sign may catch it
    expect(tile.contains(document.activeElement)).toBe(false);
  });

  it("shows no guide sign without a guide label and adds no tab stop", () => {
    render(
      <MemoryRouter>
        <DeckCard deck={deck} />
      </MemoryRouter>
    );
    // the badge itself, by its own selector: asserting only its title would
    // pass for a badge rendered without one
    expect(screen.queryByTestId("deck-card-guide-badge")).toBeNull();
    expect(document.querySelector('[title="Guide available"]')).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(document.querySelectorAll("[tabindex]").length).toBe(0);
  });
});

describe("DeckCard meta share for a window", () => {

  it("shows the share with no NEW text and no arrow when every deck in the window is new", () => {
    const [settled] = settleAllNewShares([allNew("Test Deck", 0.1)]);
    render(
      <MemoryRouter>
        <DeckCard deck={deck} metaShare={settled} />
      </MemoryRouter>
    );
    const share = screen.getByText("10.0%");
    expect(share.querySelector("svg")).toBeNull();
    expect(screen.queryByText("NEW")).toBeNull();
  });

  it("shows NEW for a new deck and share with an arrow for the others in a mixed window", () => {
    const [newDeck, established] = [
      allNew("Test Deck", 0.1),
      { ...allNew("Other Deck", 0.2), isNew: false, sharePrev: 0.15, delta: 0.05 },
    ];
    render(
      <MemoryRouter>
        <DeckCard deck={deck} metaShare={newDeck} />
        <DeckCard deck={{ ...deck, id: "deck-2", name: "Other Deck" }} metaShare={established} />
      </MemoryRouter>
    );
    expect(screen.getByText("NEW")).toBeTruthy();
    const share = screen.getByText("20.0%");
    expect(share.querySelector("svg")).not.toBeNull();
  });
});
