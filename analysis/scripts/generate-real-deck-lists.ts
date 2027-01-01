// Snapshots the real tournament deck lists the naming golden replays, so the
// golden stops depending on public/data/best-decks.json, which the pipeline
// rewrites for the frontend.
//
//   cd analysis && yarn real-decks:generate
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { byCodeUnit } from "../src/utils/compare";
import { isJsonObject } from "../../src/app/json";
import { moduleDir } from "../src/utils/module-paths";

const SOURCE = resolve(moduleDir(import.meta.url), "../../public/data/best-decks.json");
const OUT = resolve(moduleDir(import.meta.url), "../src/__fixtures__/real-deck-lists.json");

interface BestDeckArchetype {
  name: string;
  lists: { cards: string[] }[];
}

const isBestDeckArchetype = (value: unknown): value is BestDeckArchetype =>
  isJsonObject(value) &&
  typeof value.name === "string" &&
  Array.isArray(value.lists) &&
  value.lists.every(
    (list) =>
      isJsonObject(list) &&
      Array.isArray(list.cards) &&
      list.cards.every((card) => typeof card === "string")
  );

const parsed: unknown = JSON.parse(readFileSync(SOURCE, "utf8"));
if (!Array.isArray(parsed) || !parsed.every(isBestDeckArchetype)) {
  throw new Error(`${SOURCE} does not hold deck archetypes`);
}
const bestDecks = parsed;


const snapshot = bestDecks
  .map((archetype) => ({
    name: archetype.name,
    lists: archetype.lists
      .map((list) => ({ cards: [...list.cards].sort(byCodeUnit) }))
      .sort((a, b) => byCodeUnit(a.cards.join(","), b.cards.join(","))),
  }))
  .sort((a, b) => byCodeUnit(a.name, b.name));

writeFileSync(OUT, `${JSON.stringify(snapshot, null, 2)}\n`);
console.log(
  `wrote ${snapshot.length} archetypes, ` +
    `${snapshot.reduce((acc, a) => acc + a.lists.length, 0)} lists, to ${OUT}`
);
