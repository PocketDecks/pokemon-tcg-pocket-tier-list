const test = require("node:test");
const assert = require("node:assert/strict");
const { deckNameToIconIds } = require("../deck-name.mjs");
const cards = require("pokemon-tcg-pocket-cards/data/v5/cards.core.min.json");

const cardsById = new Map(cards.map((card) => [card.id, card]));

const cases = [
  ["mega-mewtwo-y-ex-p-c-002&giratina-ex-a2b-035", ["pc-002", "a2b-035"]],
  ["professors-research-p-a-007", ["pa-007"]],
  ["torchic-p-b-007", ["pb-007"]],
  ["mega-altaria-ex-b1-102&espeon-b3a-020", ["b1-102", "b3a-020"]],
];

test("shared deck-name parser derives real catalogue icon ids", () => {
  for (const [name, expected] of cases) {
    const actual = deckNameToIconIds(name);
    assert.deepStrictEqual(actual, expected, name);
    for (const id of actual) {
      assert.ok(cardsById.has(id), `${id} missing from the catalogue`);
    }
  }
});
