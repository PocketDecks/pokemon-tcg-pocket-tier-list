// A set can hold several cards of the same name (Oricorio A3 has four distinct
// attacks). A Limitless slug names the card without its number, so the deck
// store decides which printing the archetype actually plays. Run after a
// download: yarn card-printings:generate
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { decksDir } from "../src/utils/data-paths";
import { canonSet } from "../src/utils/set-codes";
import { isJsonObject } from "../../src/app/json";
import { moduleDir } from "../src/utils/module-paths";

const STORE = resolve(decksDir());
const OUT = resolve(moduleDir(import.meta.url), "../src/data/card-printings.json");

interface StoredCard {
  set: string;
  number: string;
  name: string;
}

const isStoredCard = (value: unknown): value is StoredCard =>
  isJsonObject(value) &&
  typeof value.set === "string" &&
  typeof value.number === "string" &&
  typeof value.name === "string";

const isStoredDeck = (value: unknown): value is { cards: StoredCard[] } =>
  isJsonObject(value) && Array.isArray(value.cards) && value.cards.every(isStoredCard);

const counts = new Map<string, Map<string, number>>();

for (const file of readdirSync(STORE).filter((name) => name.endsWith(".ndjson")).sort()) {
  for (const line of readFileSync(resolve(STORE, file), "utf8").split("\n")) {
    if (!line) continue;
    const parsed: unknown = JSON.parse(line);
    if (!isStoredDeck(parsed)) throw new Error(`deck store line is not a deck: ${file}`);
    for (const card of parsed.cards) {
      const key = `${canonSet(card.set)} ${card.name}`;
      const byNumber = counts.get(key) ?? new Map<string, number>();
      const number = String(Number(card.number));
      byNumber.set(number, (byNumber.get(number) ?? 0) + 1);
      counts.set(key, byNumber);
    }
  }
}

const printings: Record<string, Record<string, string>> = {};
let ambiguous = 0;

for (const key of [...counts.keys()].sort()) {
  const byNumber = counts.get(key);
  if (!byNumber || byNumber.size < 2) continue;
  ambiguous++;
  const [set, ...rest] = key.split(" ");
  const name = rest.join(" ");
  const [number] = [...byNumber].sort(
    (a, b) => b[1] - a[1] || Number(a[0]) - Number(b[0])
  )[0];
  printings[set] = { ...(printings[set] ?? {}), [name]: number };
}

writeFileSync(OUT, `${JSON.stringify(printings, null, 2)}\n`);
console.log(`wrote ${ambiguous} ambiguous printings to ${OUT}`);
