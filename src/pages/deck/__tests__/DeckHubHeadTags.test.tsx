import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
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

const PREVIOUS_DECK_ID = "mega-altaria-ex-b1-102&espeon-b3a-020";
const PREVIOUS_TITLE = "Mega Altaria ex & Espeon | Pokémon TCG Pocket Deck Stats and Matchups";
const PREVIOUS_IMAGE = `https://pocketdecks.top/og/deck/${PREVIOUS_DECK_ID}.png`;

const HUB = <DeckHubHeadTags name="Charizard ex" slug="charizard-ex" status="live" />;

const stubPrerenderedDeckHead = () => {
  for (const [attribute, name, value] of [
    ["property", "og:title", PREVIOUS_TITLE],
    ["property", "og:description", "Pokémon TCG Pocket deck profile for Mega Altaria ex & Espeon."],
    ["property", "og:image", PREVIOUS_IMAGE],
    ["property", "og:url", `https://pocketdecks.top/deck/${PREVIOUS_DECK_ID}/`],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", PREVIOUS_TITLE],
    ["name", "twitter:description", "Pokémon TCG Pocket deck profile for Mega Altaria ex & Espeon."],
    ["name", "twitter:image", PREVIOUS_IMAGE],
    ["name", "description", "Pokémon TCG Pocket deck profile for Mega Altaria ex & Espeon."],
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
    stubPrerenderedDeckHead();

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

  it("keeps the deck page's own tags when a deck page renders after a hub", () => {
    stubPrerenderedDeckHead();

    renderAt(
      `/deck/${PREVIOUS_DECK_ID}`,
      <DeckHeadTags deck={{ id: PREVIOUS_DECK_ID, name: PREVIOUS_DECK_ID }} />
    );

    expect(contents('meta[property="og:image"]')).toEqual([PREVIOUS_IMAGE]);
    expect(contents('meta[property="og:title"]')).toEqual([PREVIOUS_TITLE]);
    expect(contents('meta[name="twitter:title"]')).toEqual([PREVIOUS_TITLE]);
    expect(contents('meta[name="twitter:image"]')).toEqual([PREVIOUS_IMAGE]);
    expect(contents('meta[name="twitter:card"]')).toEqual(["summary_large_image"]);
  });

  it("leaves one description and one social set behind for a route that restamps nothing", () => {
    stubPrerenderedDeckHead();

    const view = renderAt("/deck/charizard-ex", HUB);
    view.unmount();

    expect(contents('meta[name="description"]')).toEqual([ENGLISH.description]);
    expect(contents('meta[property="og:image"]')).toEqual(["https://pocketdecks.top/og-image.webp"]);
    expect(contents('meta[name="twitter:card"]')).toEqual(["summary_large_image"]);
  });
});
