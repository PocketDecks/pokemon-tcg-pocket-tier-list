import coreCards from "pokemon-tcg-pocket-cards/data/v5/cards.core.no-image.json";
import { canonSet, cardKey, STANDARD_SET_CODES } from "../utils/set-codes";
import printings from "../data/card-printings.json";
import { resolveSlug, slugTokens } from "../utils/slug-cards";

const keys = (slug: string): string[] =>
  resolveSlug(slug).map((c) => cardKey(c.name, c.set, c.number));

type CoreCard = {
  id: string;
  name: string;
  set_code: string;
  deckBuilderNr?: number;
};
const core = coreCards as CoreCard[];
const standardCodes = new Set(
  STANDARD_SET_CODES.map((code) => code.toLowerCase())
);
const b4bCards = core.filter((card) => card.set_code === "b4b");
const b4bVenusaur = b4bCards.find((card) => card.name === "Mega Venusaur ex");
const venusaurBase = b4bVenusaur
  ? core.find(
      (card) =>
        standardCodes.has(card.set_code) &&
        card.deckBuilderNr === b4bVenusaur.deckBuilderNr
    )
  : undefined;

describe("slugTokens", () => {
  it("splits a two-card slug into name/set pairs", () => {
    expect(slugTokens("miraidon-ex-b3a-magnezone-b1a")).toEqual([
      ["miraidon-ex", "b3a"],
      ["magnezone", "b1a"],
    ]);
  });

  it("emits one token per set code, leaving the hyphen-merge to resolveToken", () => {
    // hydreigon-mega-absol-ex-b1 carries a single set code, so it is one token;
    // resolveToken then splits the name on the hyphen into two cards.
    expect(slugTokens("hydreigon-mega-absol-ex-b1")).toEqual([
      ["hydreigon-mega-absol-ex", "b1"],
    ]);
  });
});

describe("resolveSlug", () => {
  it("resolves a plain two-card slug to its card keys", () => {
    expect(keys("miraidon-ex-b3a-magnezone-b1a")).toEqual([
      "Miraidon ex B3a 19",
      "Magnezone B1a 26",
    ]);
  });

  it("splits a hyphen-merged token into two cards", () => {
    expect(keys("hydreigon-mega-absol-ex-b1")).toEqual([
      "Hydreigon B1 157",
      "Mega Absol ex B1 151",
    ]);
  });

  it("folds reprint-set (A4b) cards onto the earliest earlier printing", () => {
    // A4b is a deluxe reprint set, so its listings must not span an extra row.
    expect(keys("palkia-ex-a4b")).toEqual(["Palkia ex A2 49"]);
  });

  it("folds reprint-set (B4b) cards onto the earliest earlier printing", () => {
    expect(b4bCards.length).toBeGreaterThan(0);
    expect(b4bVenusaur).toBeDefined();
    expect(venusaurBase).toBeDefined();
    if (!venusaurBase) throw new Error("missing B4b Venusaur");
    const base = venusaurBase;
    const number = String(Number(base.id.split("-").pop()));
    const expected = cardKey(base.name, canonSet(base.set_code), number);
    expect(keys("mega-venusaur-ex-b4b")).toEqual([expected]);
  });

  it("expands the rockets spelling to the apostrophe card name", () => {
    expect(keys("team-rockets-mewtwo-ex-b3")).toEqual([
      "Team Rocket's Mewtwo B4a 30",
    ]);
  });

  it("returns an empty array for a slug with no resolvable token", () => {
    expect(resolveSlug("not-a-real-card-z9")).toEqual([]);
  });

  it("resolves a two-card slug with the wanted-set spelling each", () => {
    expect(resolveSlug("gyarados-ex-a1a-greninja-a1").map((c) => c.name)).toEqual([
      "Gyarados ex",
      "Greninja",
    ]);
  });

  it("returns empty for a slug with a leftover numbered suffix", () => {
    // mega-altaria-ex-b1-102 leaves -102 unmatched, so it is incomplete.
    expect(resolveSlug("mega-altaria-ex-b1-102")).toEqual([]);
  });

  it("resolves a two-card promo slug with a p-a suffix", () => {
    expect(resolveSlug("starmie-ex-a1-lapras-ex-p-a").map((c) => c.name)).toEqual([
      "Starmie ex",
      "Lapras ex",
    ]);
  });

  it("returns empty for a slug with an unmatched suffix", () => {
    // slugTokens matches miraidon-ex-b3a then stops at the trailing -zzz,
    // so the input was not fully consumed.
    expect(resolveSlug("miraidon-ex-b3a-zzz")).toEqual([]);
  });

  it("returns empty when one token resolves to no cards", () => {
    // Both tokens are consumed, so this reaches the per-token check rather
    // than being rejected earlier as incomplete: zzzz is not a card.
    expect(resolveSlug("zzzz-a1-pikachu-ex-a2b")).toEqual([]);
  });

  it("returns empty for a partly resolvable slug with an unmatched tail", () => {
    // miraidon-ex-b3a resolves, but the trailing -not-a-real-card-z9 is never
    // tokenised, so the input was not fully consumed.
    expect(resolveSlug("miraidon-ex-b3a-not-a-real-card-z9")).toEqual([]);
  });
});

describe("resolveSlug printings", () => {
  it("picks the printing the store plays when a set holds several of one name", () => {
    expect(keys("oricorio-a3")).toEqual(["Oricorio A3 66"]);
    expect(keys("lycanroc-a3")).toEqual(["Lycanroc A3 101"]);
    expect(keys("wormadam-a2")).toEqual(["Wormadam A2 115"]);
    expect(keys("rowlet-a3")).toEqual(["Rowlet A3 10"]);
  });

  it("keeps every mapped printing resolvable in the card data", () => {
    for (const [set, byName] of Object.entries(printings)) {
      for (const [name, number] of Object.entries(byName)) {
        const found = core.find(
          (card) =>
            canonSet(card.set_code) === set &&
            card.name === name &&
            String(Number(card.id.split("-").pop())) === String(Number(number))
        );
        expect(found, `${name} ${set} ${number}`).toBeDefined();
      }
    }
  });
});
