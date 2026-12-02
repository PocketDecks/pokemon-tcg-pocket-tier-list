// scripts/generate-acquisition.mjs
//
// Regenerates src/content/acquisition.min.json from the installed
// pokemon-tcg-pocket-cards collection export. Only id, pack, pack_points and
// trade_cost are kept, so the deck page's collection section can show real
// acquisition amounts without importing the full catalogue into the bundle.
// Run after a catalogue update; the committed subset is what the app reads.
// With --check the projection is rebuilt in memory and compared against the
// committed file without writing anything; a missing or stale output exits 1
// and reports it. Normal generation (re)creates the output file.
import fs from "node:fs";
import { createRequire } from "node:module";

const checkOnly = process.argv.includes("--check");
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
const projected = JSON.stringify(subset);
if (checkOnly) {
  let committed;
  try {
    committed = fs.readFileSync(out, "utf8");
  } catch {
    console.error(`acquisition subset is missing: ${out.pathname}`);
    console.error("run node scripts/generate-acquisition.mjs to generate it, then review the diff");
    process.exit(1);
  }
  if (projected !== committed) {
    const catalogued = JSON.parse(committed);
    let first = null;
    for (const id of Object.keys(subset)) {
      if (JSON.stringify(subset[id]) !== JSON.stringify(catalogued[id])) {
        first = { id, committed: catalogued[id] ?? null, projected: subset[id] };
        break;
      }
    }
    console.error(`acquisition subset is stale: first differing record ${JSON.stringify(first)}`);
    console.error("run node scripts/generate-acquisition.mjs to regenerate, then review the diff");
    process.exit(1);
  }
  console.log(`acquisition subset: fresh (${Object.keys(subset).length} entries)`);
} else {
  fs.writeFileSync(out, projected);
  console.log(`acquisition subset: ${Object.keys(subset).length} entries -> ${out.pathname}`);
}
