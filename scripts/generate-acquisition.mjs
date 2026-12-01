// scripts/generate-acquisition.mjs
//
// Regenerates src/content/acquisition.min.json from the installed
// pokemon-tcg-pocket-cards collection export. Only id, pack, pack_points and
// trade_cost are kept, so the deck page's collection section can show real
// acquisition amounts without importing the full catalogue into the bundle.
// Run after a catalogue update; the committed subset is what the app reads.
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const collection = require("pokemon-tcg-pocket-cards/collection");

const subset = {};
for (const card of collection) {
  const entry = {};
  if (card.pack) entry.p = card.pack;
  if (card.pack_points !== undefined && card.pack_points !== null) entry.pp = card.pack_points;
  if (card.trade_cost !== undefined && card.trade_cost !== null) entry.tc = card.trade_cost;
  if (Object.keys(entry).length > 0) subset[card.id] = entry;
}

const out = new URL("../src/content/acquisition.min.json", import.meta.url);
fs.writeFileSync(out, JSON.stringify(subset));
console.log(`acquisition subset: ${Object.keys(subset).length} entries -> ${out.pathname}`);
