import { describe, expect, it } from "vitest";
import { normaliseCard, normaliseMultipleCards } from "../cards-api";
import type { RawCardType } from "../cards-api";
import fixture from "../__fixtures__/cards.json";

const RARITIES = new Set(["◊", "◊◊", "◊◊◊", "◊◊◊◊", "☆", "☆☆", "Promo", "???"]);

const isRawCard = (value: unknown): value is RawCardType => {
  if (typeof value !== "object" || value === null) return false;
  if (!("id" in value) || typeof value.id !== "string") return false;
  if (!("name" in value) || typeof value.name !== "string") return false;
  if (!("set_code" in value) || typeof value.set_code !== "string") return false;
  if (!("pack" in value) || typeof value.pack !== "string") return false;
  if (!("type" in value) || typeof value.type !== "string") return false;
  if (!("subtype" in value) || typeof value.subtype !== "string") return false;
  if (!("rarity" in value) || typeof value.rarity !== "string" || !RARITIES.has(value.rarity)) return false;
  if (!("deckBuilderNr" in value) || typeof value.deckBuilderNr !== "number") return false;
  if (!("image" in value) || typeof value.image !== "string") return false;
  if ("subtype_2" in value && value.subtype_2 !== undefined && value.subtype_2 !== null && typeof value.subtype_2 !== "string") return false;
  if ("stage" in value && value.stage !== undefined && value.stage !== null && typeof value.stage !== "string") return false;
  if ("ex" in value && value.ex !== undefined && value.ex !== null && typeof value.ex !== "boolean") return false;
  if ("mega" in value && value.mega !== undefined && value.mega !== null && typeof value.mega !== "boolean") return false;
  if ("health" in value && value.health !== undefined && value.health !== null && typeof value.health !== "number") return false;
  if ("points" in value && value.points !== undefined && value.points !== null && typeof value.points !== "number") return false;
  if (
    "special_tags" in value &&
    value.special_tags !== undefined &&
    value.special_tags !== null &&
    (!Array.isArray(value.special_tags) || !value.special_tags.every((tag) => typeof tag === "string"))
  ) return false;
  return true;
};

const parseCards = (value: unknown): RawCardType[] => {
  if (!Array.isArray(value)) throw new Error("Card fixture is not an array");
  const cards: RawCardType[] = [];
  for (const card of value) {
    if (!isRawCard(card)) throw new Error("Card fixture contains an invalid card");
    cards.push(card);
  }
  return cards;
};

const fixtureCards = parseCards(fixture);

// Copied from the live v5.1.0 payload: a Pokémon, a Trainer, an ex Pokémon.
const [bulbasaur, erika, venusaurEx] = fixtureCards;

describe("normaliseCard", () => {
  it("maps set_code to set", () => {
    expect(normaliseCard(bulbasaur).set).toBe("a1");
  });

  it("points type at the elemental type and supertype at the card class", () => {
    const card = normaliseCard(bulbasaur);
    expect(card.type).toBe("Grass");
    expect(card.supertype).toBe("Pokémon");
  });

  it("keeps ex as a boolean", () => {
    expect(normaliseCard(bulbasaur).ex).toBe(false);
    expect(normaliseCard(venusaurEx).ex).toBe(true);
  });

  it("normalises Trainers so they are identifiable by supertype", () => {
    const card = normaliseCard(erika);
    expect(card.supertype).toBe("Trainer");
    expect(card.type).toBe("Supporter");
    expect(card.stage).toBeNull();
    expect(card.health).toBeNull();
  });

  it("carries the remaining fields through untouched", () => {
    expect(normaliseCard(venusaurEx)).toEqual({
      id: "a1-004",
      name: "Venusaur ex",
      rarity: "◊◊◊◊",
      pack: "Mewtwo",
      type: "Grass",
      type2: null,
      supertype: "Pokémon",
      health: 190,
      stage: "Stage 2",
      image: venusaurEx.image,
      ex: true,
      set: "a1",
      deckBuilderNr: 4,
    });
  });

  it("normalises every record in a payload", () => {
    expect(normaliseMultipleCards(fixtureCards)).toHaveLength(fixtureCards.length);
  });

  it("carries deckBuilderNr through from the payload", () => {
    expect(normaliseCard(bulbasaur).deckBuilderNr).toBe(1);
    expect(normaliseCard(erika).deckBuilderNr).toBe(1_000_011);
    expect(normaliseCard(venusaurEx).deckBuilderNr).toBe(4);
  });

  it("coerces sparse core-payload fields to their old-payload values", () => {
    const coreTrainer: RawCardType = {
      id: "a1-219",
      name: "Erika",
      set_code: "a1",
      pack: "Charizard",
      type: "Trainer",
      subtype: "Supporter",
      rarity: "\u25CA\u25CA",
      image: "https://example.com/a1-219.webp",
      deckBuilderNr: 1_000_011,
    };
    const card = normaliseCard(coreTrainer);
    expect(card.ex).toBe(false);
    expect(card.health).toBeNull();
    expect(card.stage).toBeNull();
    expect(card.deckBuilderNr).toBe(1_000_011);
  });
});

describe("filter predicates against normalised cards", () => {
  const cards = normaliseMultipleCards(fixtureCards);
  const matchesEnergy = (energy: string) =>
    cards.filter((c) => c.type === energy || c.supertype === "Trainer");
  const withoutEx = () =>
    cards.filter((c) => c.supertype === "Trainer" || !c.ex);

  it("matches Grass Pokémon and lets Trainers through any energy filter", () => {
    expect(matchesEnergy("Grass").map((c) => c.id)).toEqual([
      "a1-001",
      "a1-219",
      "a1-004",
    ]);
    expect(matchesEnergy("Fire").map((c) => c.id)).toEqual(["a1-219"]);
  });

  it("drops ex Pokémon but keeps Trainers when ex is excluded", () => {
    expect(withoutEx().map((c) => c.id)).toEqual(["a1-001", "a1-219"]);
  });
});
