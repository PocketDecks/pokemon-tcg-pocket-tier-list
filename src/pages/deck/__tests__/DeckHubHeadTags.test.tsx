import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import DeckHubHeadTags from "../DeckHubHeadTags";
import DeckHeadTags from "../DeckHeadTags";
import { hubHead } from "../../../app/deck-friendly-name";

const renderAt = (entry: string, element: React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="*" element={element} />
      </Routes>
    </MemoryRouter>
  );

const contents = (selector: string) =>
  [...document.head.querySelectorAll(selector)].map((tag) => tag.getAttribute("content"));

const ENGLISH = hubHead("Charizard ex", "live", false);

const DECK_ID = "mega-altaria-ex-b1-102&espeon-b3a-020";
const DECK_TITLE = "Mega Altaria ex & Espeon | Pokémon TCG Pocket Deck Stats and Matchups";
const DECK_IMAGE = `https://pocketdecks.top/og/deck/${DECK_ID}.png`;

const HUB = <DeckHubHeadTags name="Charizard ex" slug="charizard-ex" status="live" />;

const stubTierListHead = () => {
  for (const [attribute, name, value] of [
    ["property", "og:title", "Pokemon TCG Pocket Tier List: Best Dual Fusion Decks | Top Pocket Decks"],
    ["property", "og:description", "Pokemon TCG Pocket tier list for Dual Fusion."],
    ["property", "og:image", "https://pocketdecks.top/og-image.webp"],
    ["property", "og:url", "https://pocketdecks.top/tier-list/"],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", "Pokemon TCG Pocket Tier List: Best Dual Fusion Decks | Top Pocket Decks"],
    ["name", "twitter:description", "Pokemon TCG Pocket tier list for Dual Fusion."],
    ["name", "twitter:image", "https://pocketdecks.top/og-image.webp"],
    ["name", "description", "Pokemon TCG Pocket tier list for Dual Fusion."],
  ] as const) {
    const tag = document.createElement("meta");
    tag.setAttribute(attribute, name);
    tag.setAttribute("content", value);
    document.head.append(tag);
  }
};

describe("DeckHubHeadTags", () => {
  beforeEach(() => {
    for (const selector of [
      'meta[name="description"]',
      'meta[property^="og:"]',
      'meta[name^="twitter:"]',
    ]) {
      for (const tag of document.head.querySelectorAll(selector)) tag.remove();
    }
  });

  it("gives the hub page exactly one Open Graph image and one Twitter card", () => {
    renderAt("/deck/charizard-ex", HUB);

    expect(contents('meta[property="og:image"]')).toEqual(["https://pocketdecks.top/og-image.webp"]);
    expect(contents('meta[name="twitter:card"]')).toEqual(["summary_large_image"]);
    expect(contents('meta[name="twitter:image"]')).toEqual(["https://pocketdecks.top/og-image.webp"]);
  });

  it("stamps the hub title and description on Open Graph and Twitter alike", () => {
    renderAt("/deck/charizard-ex", HUB);

    expect(contents('meta[property="og:title"]')).toEqual([ENGLISH.title]);
    expect(contents('meta[property="og:description"]')).toEqual([ENGLISH.description]);
    expect(contents('meta[name="twitter:title"]')).toEqual([ENGLISH.title]);
    expect(contents('meta[name="twitter:description"]')).toEqual([ENGLISH.description]);
    expect(contents('meta[name="description"]')).toEqual([ENGLISH.description]);
    expect(contents('meta[property="og:url"]')).toEqual([
      "https://pocketdecks.top/deck/charizard-ex/",
    ]);
  });

  it("replaces a prerendered deck head in place instead of stacking a second set", () => {
    stubTierListHead();

    renderAt("/deck/charizard-ex", HUB);

    expect(contents('meta[property="og:image"]')).toEqual(["https://pocketdecks.top/og-image.webp"]);
    expect(contents('meta[property="og:title"]')).toEqual([ENGLISH.title]);
    expect(contents('meta[property="og:url"]')).toEqual([
      "https://pocketdecks.top/deck/charizard-ex/",
    ]);
    expect(contents('meta[name="twitter:title"]')).toEqual([ENGLISH.title]);
    expect(contents('meta[name="twitter:image"]')).toEqual(["https://pocketdecks.top/og-image.webp"]);
    expect(contents('meta[name="twitter:card"]')).toEqual(["summary_large_image"]);
  });

  it("restores the previous values when the owning route unmounts", () => {
    stubTierListHead();

    const view = renderAt("/deck/charizard-ex", HUB);
    expect(contents('meta[name="twitter:title"]')).toEqual([ENGLISH.title]);

    view.unmount();

    expect(contents('meta[name="twitter:title"]')).toEqual([
      "Pokemon TCG Pocket Tier List: Best Dual Fusion Decks | Top Pocket Decks",
    ]);
    expect(contents('meta[name="twitter:image"]')).toEqual(["https://pocketdecks.top/og-image.webp"]);
    expect(contents('meta[name="description"]')).toEqual([
      "Pokemon TCG Pocket tier list for Dual Fusion.",
    ]);
  });

  it("lets a deck page take the head over from a rendered hub", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/deck/charizard-ex"]}>
        <Routes>
          <Route path="/deck/charizard-ex" element={HUB} />
          <Route
            path={`/deck/${DECK_ID}`}
            element={<DeckHeadTags deck={{ id: DECK_ID, name: DECK_ID }} />}
          />
        </Routes>
        <Link to={`/deck/${DECK_ID}`}>open deck</Link>
      </MemoryRouter>
    );
    expect(contents('meta[name="twitter:title"]')).toEqual([ENGLISH.title]);

    await user.click(screen.getByRole("link", { name: "open deck" }));

    expect(contents('meta[property="og:image"]')).toEqual([DECK_IMAGE]);
    expect(contents('meta[property="og:title"]')).toEqual([DECK_TITLE]);
    expect(contents('meta[name="twitter:title"]')).toEqual([DECK_TITLE]);
    expect(contents('meta[name="twitter:image"]')).toEqual([DECK_IMAGE]);
    expect(contents('meta[name="twitter:card"]')).toEqual(["summary_large_image"]);
  });
});
