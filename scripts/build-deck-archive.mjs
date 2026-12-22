import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { byCodeUnit } from "./compare.js";
import { deckArchetypeSlug, deckVariantSlug, hubDisplayName } from "./deck-archetype.mjs";
import { writeFileAtomic } from "./atomic-write.mjs";
import { isMainModule } from "./is-main-module.mjs";
import { isListedExpansion } from "../src/app/expansion-policy.mjs";

const ROOT = path.join(import.meta.dirname, "..");
const DATA_FILE = path.join(ROOT, "public", "data", "best-decks.json");
const HISTORICAL_FILE = path.join(ROOT, "public", "data", "historical-trends.json");
const OUT_FILE = path.join(ROOT, "public", "data", "deck-archive.json");
const HUBS_DIR = path.join(ROOT, "public", "data", "hubs");
const MANIFEST_FILE = path.join(ROOT, "scripts", "data", "era-memberships.json");

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

const currentSnapshotDate = () => {
  const trends = readJson(HISTORICAL_FILE);
  return trends.map((row) => row.date).sort().at(-1) ?? new Date().toISOString().slice(0, 10);
};

const snapshotDate = (commit) => {
  const output = execFileSync("git", ["show", "-s", "--format=%cs", commit], {
    cwd: ROOT,
    encoding: "utf8",
  }).trim();
  return output;
};

const snapshotCommits = () =>
  execFileSync("git", ["log", "--format=%H", "--", "public/data/best-decks.json"], {
    cwd: ROOT,
    encoding: "utf8",
  })
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);

const namesAtCommit = (commit) => {
  const raw = execFileSync("git", ["show", `${commit}:public/data/best-decks.json`], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  return readJsonFromText(raw).map((deck) => deck.name);
};

const readJsonFromText = (text) => JSON.parse(text);
const oldSlug = (name) => name.toLowerCase().replaceAll(/\s/g, "-");

const snapshotNames = (commit) => {
  const names = namesAtCommit(commit);
  return names.map((name) => ({ name, variant: deckVariantSlug(name), legacy: oldSlug(name) }));
};

const seedArchive = () => {
  const archive = new Map();
  for (const commit of snapshotCommits().reverse()) {
    const date = snapshotDate(commit);
    for (const { name, variant, legacy } of snapshotNames(commit)) {
      const hub = deckArchetypeSlug(name);
      const existing = archive.get(variant);
      const legacySlugs = new Set(existing?.legacySlugs ?? []);
      if (legacy !== variant) legacySlugs.add(legacy);
      archive.set(variant, {
        variant,
        hub,
        name,
        firstSeen: existing?.firstSeen ?? date,
        lastSeen: date,
        legacySlugs: legacySlugs.size > 0 ? [...legacySlugs].sort(byCodeUnit) : undefined,
      });
    }
  }
  return [...archive.values()].sort((a, b) => a.variant.localeCompare(b.variant));
};

const mergeCurrent = (archive) => {
  const byVariant = new Map(archive.map((entry) => [entry.variant, entry]));
  const date = currentSnapshotDate();
  for (const deck of readJson(DATA_FILE)) {
    const variant = deckVariantSlug(deck.name);
    const previous = byVariant.get(variant);
    byVariant.set(variant, {
      variant,
      hub: deckArchetypeSlug(deck.name),
      name: deck.name,
      firstSeen: previous?.firstSeen ?? date,
      lastSeen: date,
      legacySlugs: previous?.legacySlugs ?? undefined,
    });
  }
  const clamped = [...byVariant.values()].map((entry) =>
    entry.firstSeen > entry.lastSeen ? { ...entry, firstSeen: entry.lastSeen } : entry
  );
  return clamped.sort((a, b) => a.variant.localeCompare(b.variant));
};

const CARD_ID = /^\d+:[a-z0-9-]+$/;

const legacyCardId = (card) => {
  if (!card || typeof card !== "object") return null;
  const { count, set, number } = card;
  if (!Number.isInteger(count) || count < 1 || typeof set !== "string" || typeof number !== "string") return null;
  if (!/^\d+$/.test(number)) return null;
  const code = set.toLowerCase().replaceAll(/[^a-z0-9]/g, "");
  return code ? `${count}:${code}-${number.padStart(3, "0")}` : null;
};

const bestList = (deck) => {
  const lists = Array.isArray(deck.lists)
    ? deck.lists.filter((list) => Array.isArray(list?.cards) && list.cards.length > 0)
    : [];
  if (lists.length === 0) return undefined;
  const scored = lists.filter((list) => typeof list.score === "number");
  return scored.length === 0 ? lists[0] : scored.reduce((top, list) => (list.score > top.score ? list : top));
};

export const listCardIds = (deck) => {
  const best = bestList(deck);
  if (best !== undefined) {
    return best.cards.every((card) => typeof card === "string" && CARD_ID.test(card)) ? [...best.cards] : [];
  }
  if (Array.isArray(deck.cards)) {
    const ids = deck.cards.map(legacyCardId);
    return ids.every((id) => id !== null) ? ids : [];
  }
  return [];
};

export const deckShare = (deck) =>
  typeof deck.percentOfGames === "number"
    ? deck.percentOfGames
    : typeof deck.popularity === "number"
      ? deck.popularity
      : null;

const inSightingRange = (range, date) =>
  range === undefined || (date >= range.firstSeen && date <= range.lastSeen);

export const variantStateFromSnapshots = (snapshots, ranges = new Map()) => {
  const state = new Map();
  for (const { date, decks } of snapshots) {
    for (const deck of decks) {
      const variant = deckVariantSlug(deck.name);
      const share = deckShare(deck);
      let record = state.get(variant);
      if (record === undefined) {
        record = { cards: listCardIds(deck), peakShare: null, peakDate: null };
        state.set(variant, record);
      }
      if (share !== null && inSightingRange(ranges.get(variant), date) && (record.peakShare === null || share > record.peakShare)) {
        record.peakShare = share;
        record.peakDate = date;
      }
    }
  }
  return new Map(
    [...state].map(([variant, record]) => [
      variant,
      { cards: record.cards, peakShare: record.peakShare, peakDate: record.peakDate },
    ])
  );
};

export const applyLive = (state, decks, date) => {
  for (const deck of decks) {
    const variant = deckVariantSlug(deck.name);
    const share = deckShare(deck);
    const current = state.get(variant) ?? { cards: [], peakShare: null, peakDate: null };
    current.cards = listCardIds(deck);
    if (share !== null && (current.peakShare === null || share > current.peakShare)) {
      current.peakShare = share;
      current.peakDate = date;
    }
    state.set(variant, current);
  }
  return state;
};

export const variantStateFromHubs = (hubs) => {
  const state = new Map();
  for (const hub of hubs) {
    for (const variant of hub.variants) {
      state.set(variant.variant, {
        cards: variant.cards,
        peakShare: variant.peakShare,
        peakDate: variant.peakDate,
        eras: variant.eras ?? [],
      });
    }
  }
  return state;
};

const PROMO_EXPANSION_ID = /^p[a-z]$/;

export const eraBoundaries = (expansions) =>
  expansions
    .filter(
      (expansion) =>
        expansion.release_date && isListedExpansion(expansion) && !PROMO_EXPANSION_ID.test(expansion.id)
    )
    .sort((a, b) => a.release_date.localeCompare(b.release_date))
    .map((expansion, index, list) => ({
      id: expansion.id,
      start: expansion.release_date,
      end: list[index + 1]?.release_date ?? null,
    }));

// One immutable publish per era. Each era keeps its last committed deck
// file, so the era list answers what that era's publish contained instead
// of when a variant was first sighted.
export const eraPublishDates = (snapshots, eras) => {
  const picks = new Map();
  for (const { date } of snapshots) {
    for (const era of eras) {
      if (date < era.start) continue;
      if (era.end !== null && date >= era.end) continue;
      const current = picks.get(era.id);
      if (current === undefined || date > current) picks.set(era.id, date);
    }
  }
  return picks;
};

export const variantErasFromSnapshots = (snapshots, eras, liveDecks, liveDate) => {
  const picks = eraPublishDates(snapshots, eras);
  const currentEra = eras.find(
    (era) => liveDate >= era.start && (era.end === null || liveDate < era.end)
  );
  if (currentEra !== undefined) picks.set(currentEra.id, liveDate);
  const wanted = new Set(picks.values());
  const byDate = new Map();
  for (const snapshot of snapshots) {
    if (wanted.has(snapshot.date)) byDate.set(snapshot.date, snapshot.decks);
  }
  byDate.set(liveDate, liveDecks);
  const sightings = new Map();
  for (const [eraId, date] of picks) {
    const decks = byDate.get(date);
    if (decks === undefined) continue;
    for (const deck of decks) {
      const variant = deckVariantSlug(deck.name);
      const list = sightings.get(variant) ?? [];
      if (!list.some((entry) => entry.era === eraId)) {
        list.push({ era: eraId, date });
      }
      sightings.set(variant, list);
    }
  }
  // The live read can predate the last committed publish in the current era;
  // keep either date, never an earlier era for it.
  for (const entry of sightings.values()) {
    entry.sort((a, b) => a.date.localeCompare(b.date));
  }
  return sightings;
};

const storedEraIds = (state) => {
  const ids = new Set();
  for (const record of state.values()) {
    for (const sighting of record.eras ?? []) ids.add(sighting.era);
  }
  return ids;
};

export const replaceEraSightings = (state, sightings) => {
  for (const [variant, record] of state) {
    record.eras = sightings.get(variant) ?? [];
  }
  return state;
};

export const missingStoredEras = (state, archive, eras) => {
  if (eras.length === 0) return [];
  const marked = storedEraIds(state);
  return eras
    .filter((era) => {
      const end = era.end ?? "9999-12-31";
      const published = archive.some((entry) => entry.lastSeen >= era.start && entry.lastSeen < end);
      return published && !marked.has(era.id);
    })
    .map((era) => era.id);
};

const latestStoredSighting = (state) => {
  let latest = null;
  for (const record of state.values()) {
    for (const sighting of record.eras ?? []) {
      if (latest === null || sighting.date > latest.date) {
        latest = { date: sighting.date, ids: new Set([sighting.era]) };
      } else if (sighting.date === latest.date) {
        latest.ids.add(sighting.era);
      }
    }
  }
  return latest;
};

export const routineEraId = (state, eras, calendarEnd, storedArchive) => {
  if (eras.length > 0) {
    const missing = missingStoredEras(state, storedArchive, eras);
    if (missing.length > 0) throw new Error(`missing era ${missing.join(", ")}`);
    const current = eras.find(
      (era) => calendarEnd >= era.start && (era.end === null || calendarEnd < era.end)
    );
    if (current === undefined) throw new Error(`missing era for ${calendarEnd}`);
    return current.id;
  }
  const latest = latestStoredSighting(state);
  if (latest === null || latest.ids.size !== 1) throw new Error("missing era publication");
  const archivedLatest = storedArchive.reduce(
    (max, entry) => (entry.lastSeen > max ? entry.lastSeen : max),
    ""
  );
  if (archivedLatest !== latest.date) throw new Error(`missing era for ${archivedLatest || calendarEnd}`);
  return [...latest.ids][0];
};

export const eraHashes = (state) => {
  const hashes = {};
  for (const eraId of storedEraIds(state)) {
    const pairs = [];
    for (const [variant, record] of state) {
      for (const sighting of record.eras ?? []) {
        if (sighting.era === eraId) pairs.push(`${variant}|${sighting.date}`);
      }
    }
    pairs.sort(byCodeUnit);
    const hash = createHash("sha256");
    for (const pair of pairs) hash.update(`${pair}\n`);
    hashes[eraId] = hash.digest("hex");
  }
  return Object.fromEntries(Object.entries(hashes).sort(([a], [b]) => byCodeUnit(a, b)));
};

export const closedEraMismatches = (state, currentEraId, manifest) => {
  const observed = eraHashes(state);
  const ids = new Set([...Object.keys(observed), ...Object.keys(manifest)]);
  ids.delete(currentEraId);
  return [...ids].filter((id) => observed[id] !== manifest[id]).sort(byCodeUnit);
};

export const eraManifestText = (state) => `${JSON.stringify(eraHashes(state), null, 2)}\n`;

export const applyRoutineEras = (state, decks, eraId, date) => {
  for (const record of state.values()) {
    record.eras = (record.eras ?? []).filter((sighting) => sighting.era !== eraId);
  }
  for (const deck of decks) {
    const record = state.get(deckVariantSlug(deck.name));
    if (record === undefined) continue;
    if (!record.eras.some((sighting) => sighting.era === eraId)) {
      record.eras.push({ era: eraId, date });
    }
    record.eras.sort((a, b) => a.date.localeCompare(b.date) || a.era.localeCompare(b.era));
  }
  return state;
};

export const hubFilesFromState = (archive, state) => {
  const grouped = new Map();
  for (const entry of archive) grouped.set(entry.hub, [...(grouped.get(entry.hub) ?? []), entry]);
  return new Map(
    [...grouped].map(([hub, entries]) => [
      hub,
      {
        hub,
        name: hubDisplayName(entries),
        variants: entries.map((entry) => {
          const record = state.get(entry.variant) ?? { cards: [], peakShare: null, peakDate: null, eras: [] };
          const variantRecord = {
            variant: entry.variant,
            name: entry.name,
            firstSeen: entry.firstSeen,
            lastSeen: entry.lastSeen,
            peakShare: record.peakShare,
            peakDate: record.peakDate,
            cards: record.cards,
          };
          if (record.eras && record.eras.length > 0) variantRecord.eras = record.eras;
          return variantRecord;
        }),
      },
    ])
  );
};

export const hubFileText = (content) => `${JSON.stringify(content, null, 2)}\n`;

const orphanHubFiles = (hubs, dir) =>
  (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter(
    (name) => name.endsWith(".json") && !hubs.has(name.slice(0, -".json".length))
  );

export const hubFileIssues = (hubs, dir = HUBS_DIR) => {
  const issues = [];
  for (const [hub, content] of hubs) {
    const file = path.join(dir, `${hub}.json`);
    if (!fs.existsSync(file)) issues.push(`${hub}.json is missing`);
    else if (fs.readFileSync(file, "utf8") !== hubFileText(content)) issues.push(`${hub}.json is stale`);
  }
  for (const name of orphanHubFiles(hubs, dir)) issues.push(`${name} is an orphan`);
  return issues;
};

const readHubFiles = () =>
  fs.existsSync(HUBS_DIR)
    ? fs
        .readdirSync(HUBS_DIR)
        .filter((name) => name.endsWith(".json"))
        .map((name) => readJson(path.join(HUBS_DIR, name)))
    : [];

function* snapshotsNewestFirst(calendarEnd) {
  for (const commit of snapshotCommits()) {
    const date = snapshotDate(commit);
    yield {
      date: date > calendarEnd ? calendarEnd : date,
      decks: readJsonFromText(
        execFileSync("git", ["show", `${commit}:public/data/best-decks.json`], {
          cwd: ROOT,
          encoding: "utf8",
          maxBuffer: 256 * 1024 * 1024,
        })
      ),
    };
  }
}

function* snapshotsAll() {
  const dates = new Map();
  for (const commit of snapshotCommits().reverse()) {
    const date = snapshotDate(commit);
    dates.set(date, commit);
  }
  const eras = eraBoundaries(readExpansions());
  const picks = eraPublishDates(
    [...dates.keys()].map((date) => ({ date })),
    eras
  );
  const wanted = new Set(picks.values());
  for (const [date, commit] of dates) {
    if (!wanted.has(date)) continue;
    yield {
      date,
      decks: readJsonFromText(
        execFileSync("git", ["show", `${commit}:public/data/best-decks.json`], {
          cwd: ROOT,
          encoding: "utf8",
          maxBuffer: 256 * 1024 * 1024,
        })
      ),
    };
  }
}

const readExpansions = () => {
  try {
    const parsed = JSON.parse(
      fs.readFileSync(
        path.join(ROOT, "node_modules", "pokemon-tcg-pocket-cards", "data", "v5", "expansions.min.json"),
        "utf8"
      )
    );
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const main = () => {
  const seeding = process.argv.includes("--seed");
  const storedArchive = seeding ? [] : readJson(OUT_FILE);
  const archive = seeding ? mergeCurrent(seedArchive()) : mergeCurrent(storedArchive);
  const calendarEnd = currentSnapshotDate();
  const ranges = new Map(archive.map((entry) => [entry.variant, { firstSeen: entry.firstSeen, lastSeen: entry.lastSeen }]));
  const liveDecks = readJson(DATA_FILE);
  const history = seeding
    ? variantStateFromSnapshots(snapshotsNewestFirst(calendarEnd), ranges)
    : variantStateFromHubs(readHubFiles());
  const state = applyLive(history, liveDecks, calendarEnd);
  if (seeding || process.argv.includes("--eras")) {
    const expansions = readExpansions();
    if (expansions.length > 0) {
      const eras = eraBoundaries(expansions);
      const sightings = variantErasFromSnapshots(
        [...snapshotsAll()],
        eras,
        liveDecks,
        calendarEnd
      );
      replaceEraSightings(state, sightings);
    }
  } else {
    const eras = eraBoundaries(readExpansions());
    const eraId = routineEraId(state, eras, calendarEnd, storedArchive);
    if (!fs.existsSync(MANIFEST_FILE)) throw new Error("missing era membership manifest");
    const mismatched = closedEraMismatches(state, eraId, readJson(MANIFEST_FILE));
    if (mismatched.length > 0) {
      throw new Error(`closed era membership mismatch: ${mismatched.join(", ")}`);
    }
    applyRoutineEras(state, liveDecks, eraId, calendarEnd);
  }
  const hubs = hubFilesFromState(archive, state);
  const output = `${JSON.stringify(archive, null, 2)}\n`;
  const manifestText = eraManifestText(state);
  if (process.argv.includes("--check")) {
    const current = fs.existsSync(OUT_FILE) ? fs.readFileSync(OUT_FILE, "utf8") : "";
    const currentManifest = fs.existsSync(MANIFEST_FILE) ? fs.readFileSync(MANIFEST_FILE, "utf8") : "";
    const issues = [
      ...(current !== output ? [`${OUT_FILE} is out of date`] : []),
      ...(currentManifest !== manifestText ? [`${MANIFEST_FILE} is out of date`] : []),
      ...hubFileIssues(hubs),
    ];
    if (issues.length > 0) {
      console.error(issues.join("\n"));
      process.exit(1);
    }
    return;
  }
  writeFileAtomic(OUT_FILE, output);
  fs.mkdirSync(path.dirname(MANIFEST_FILE), { recursive: true });
  writeFileAtomic(MANIFEST_FILE, manifestText);
  fs.mkdirSync(HUBS_DIR, { recursive: true });
  for (const [hub, content] of hubs) writeFileAtomic(path.join(HUBS_DIR, `${hub}.json`), hubFileText(content));
  for (const name of orphanHubFiles(hubs, HUBS_DIR)) fs.rmSync(path.join(HUBS_DIR, name));
  console.log(`Wrote ${archive.length} archived deck variants and ${hubs.size} hub files to ${HUBS_DIR}`);
};

if (isMainModule(import.meta.url)) main();

export { mergeCurrent, seedArchive };
