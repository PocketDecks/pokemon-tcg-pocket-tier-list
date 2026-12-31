import { createRequire } from "node:module";
import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeAll, describe, expect, it } from "vitest";
import i18n from "../../../i18n";
import DeckHeadTags from "../DeckHeadTags";

interface DeckHead {
  title: string;
  description: string;
}

interface DeckJobModule {
  deckJob: (deck: { name: string }) => object;
}

const isDeckJobModule = (value: unknown): value is DeckJobModule =>
  typeof value === "object" &&
  value !== null &&
  "deckJob" in value &&
  typeof value.deckJob === "function";

const deckModule: unknown = createRequire(import.meta.url)("../../../../scripts/prerender-decks.js");
if (!isDeckJobModule(deckModule)) throw new Error("prerender-decks.js has no deckJob export");
const { deckJob: rawDeckJob } = deckModule;

const deckJob = (deck: { name: string }): DeckHead => {
  const result = rawDeckJob(deck);
  if (
    typeof result !== "object" ||
    result === null ||
    !("title" in result) ||
    typeof result.title !== "string" ||
    !("description" in result) ||
    typeof result.description !== "string"
  ) {
    throw new Error("prerender-decks.js deckJob returned an invalid head");
  }
  return { title: result.title, description: result.description };
};

// Literal expectations on purpose: deriving them from the shared helpers would
// make the test agree with the code by construction.
const DECKS = [
  {
    id: "mega-sharpedo-ex-b4-035&chien-pao-ex-b2a-037",
    name: "mega-sharpedo-ex-b4-035&chien-pao-ex-b2a-037",
    title: "Mega Sharpedo ex & Chien Pao ex | ポケポケ デッキレシピと相性",
    description:
      "Mega Sharpedo ex & Chien Pao exのデッキレシピ、相性、勝率をまとめたページです。ポケモンカードゲーム ポケットの最新環境での立ち回りを確認できます。",
  },
  {
    id: "greninja-a1-089&mega-absol-ex-b1-151",
    name: "greninja-a1-089&mega-absol-ex-b1-151",
    title: "Mega Absol ex & Greninja | ポケポケ デッキレシピと相性",
    description:
      "Mega Absol ex & Greninjaのデッキレシピ、相性、勝率をまとめたページです。ポケモンカードゲーム ポケットの最新環境での立ち回りを確認できます。",
  },
  {
    id: "beautifly-b4-003&dustox-b4-005",
    name: "beautifly-b4-003&dustox-b4-005",
    title: "Beautifly & Dustox | ポケポケ デッキレシピと相性",
    description:
      "Beautifly & Dustoxのデッキレシピ、相性、勝率をまとめたページです。ポケモンカードゲーム ポケットの最新環境での立ち回りを確認できます。",
  },
];

const renderAt = (entry: string, deck: (typeof DECKS)[number]) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="*" element={<DeckHeadTags deck={deck} />} />
      </Routes>
    </MemoryRouter>
  );

const meta = (selector: string) =>
  document.head.querySelector(selector)?.getAttribute("content");

describe("DeckHeadTags", () => {
  beforeAll(async () => {
    await i18n.init();
    await i18n.loadNamespaces("translation");
    await i18n.changeLanguage("en");
  });

  it("keeps the English tags on the English deck page", () => {
    const job = deckJob({ name: DECKS[0].id });
    renderAt(`/deck/${DECKS[0].id}`, DECKS[0]);
    expect(document.title).toBe(job.title);
    expect(meta('meta[name="description"]')).toBe(job.description);
    expect.soft(meta('meta[property="og:title"]')).toBe(job.title);
    expect.soft(meta('meta[property="og:description"]')).toBe(job.description);
    expect(meta('meta[property="og:url"]')).toBe(
      `https://pocketdecks.top/deck/${DECKS[0].id}/`
    );
  });

  it("keeps the English finder head aligned with its recommended deck metadata", () => {
    const job = deckJob({ name: DECKS[0].id });
    renderAt("/deck/", DECKS[0]);

    expect(document.title).toBe(job.title);
    expect(meta('meta[name="description"]')).toBe(job.description);
    expect.soft(meta('meta[property="og:title"]')).toBe(job.title);
    expect.soft(meta('meta[property="og:description"]')).toBe(job.description);
  });

  it.each(DECKS)("stamps the prerendered Japanese head for $id", async (deck) => {
    await i18n.changeLanguage("ja");
    renderAt(`/ja/deck/${deck.id}`, deck);

    expect(document.title).toBe(deck.title);
    expect(document.title).not.toContain("Deck List | Top Pocket Decks");
    expect(meta('meta[name="description"]')).toBe(deck.description);
    expect(meta('meta[property="og:title"]')).toBe(deck.title);
    expect(meta('meta[property="og:description"]')).toBe(deck.description);
    expect(meta('meta[property="og:url"]')).toBe(
      `https://pocketdecks.top/ja/deck/${deck.id}/`
    );
    expect(document.head.querySelectorAll('meta[property="og:url"]')).toHaveLength(1);

    await i18n.changeLanguage("en");
  });
});
