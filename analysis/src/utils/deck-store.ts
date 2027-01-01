import fs from "node:fs";
import path from "node:path";
import type { Deck } from "./types";
import { shardIdForDate } from "./expansion-shards";
import { isJsonObject } from "../../../src/app/json";

export type StoredDeck = Omit<Deck, "name">;

export interface ShardEntry {
  file: string;
  count: number;
  minDate?: string;
  maxDate?: string;
}

export interface Manifest {
  schema: 1;
  shards: Record<string, ShardEntry>;
}

export const MANIFEST_FILE = "manifest.json";

const isShardEntry = (value: unknown): value is ShardEntry =>
  isJsonObject(value) &&
  typeof value.file === "string" &&
  typeof value.count === "number" &&
  (value.minDate === undefined || typeof value.minDate === "string") &&
  (value.maxDate === undefined || typeof value.maxDate === "string");

const isManifest = (value: unknown): value is Manifest =>
  isJsonObject(value) &&
  value.schema === 1 &&
  isJsonObject(value.shards) &&
  Object.values(value.shards).every(isShardEntry);

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

const isDeck = (value: unknown): value is StoredDeck =>
  isJsonObject(value) &&
  typeof value.id === "string" &&
  typeof value.date === "string" &&
  Array.isArray(value.cards) &&
  typeof value.pokemon === "number" &&
  typeof value.differentPokemon === "number" &&
  typeof value.winCount === "number" &&
  typeof value.lossCount === "number" &&
  typeof value.totalGames === "number" &&
  typeof value.tournamentExPercent === "number" &&
  typeof value.noTrainerPercent === "number" &&
  isStringArray(value.wins) &&
  isStringArray(value.losses);

export const emptyManifest = (): Manifest => ({ schema: 1, shards: {} });

export const readManifest = (dir: string): Manifest => {
  const file = path.join(dir, MANIFEST_FILE);
  if (!fs.existsSync(file)) return emptyManifest();
  const parsed: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!isManifest(parsed)) {
    throw new Error(`Unsupported deck store manifest at ${file}`);
  }
  return parsed;
};

const parseLines = (text: string): StoredDeck[] =>
  text
    .split("\n")
    .filter((line) => line.length > 0)
    .map((line) => {
      const deck: unknown = JSON.parse(line);
      if (!isDeck(deck)) throw new Error("Invalid deck in store shard");
      return deck;
    });

export const readShard = (dir: string, entry: ShardEntry): StoredDeck[] =>
  parseLines(fs.readFileSync(path.join(dir, entry.file), "utf8"));

export const readDecks = (dir: string, since?: Date): StoredDeck[] => {
  const manifest = readManifest(dir);
  const sinceTime = since ? since.getTime() : Number.NEGATIVE_INFINITY;
  const decks = Object.keys(manifest.shards)
    .sort()
    .filter((id) => new Date(manifest.shards[id].maxDate ?? Number.NaN).getTime() >= sinceTime)
    .flatMap((id) => readShard(dir, manifest.shards[id]));
  // A deck read twice is counted twice in every share it reaches.
  const seen = new Set<string>();
  for (const deck of decks) {
    if (seen.has(deck.id)) throw new Error(`Deck ${deck.id} appears more than once in the deck store`);
    seen.add(deck.id);
  }
  return decks;
};

const dateRange = (decks: readonly StoredDeck[]) => {
  let minTime = Infinity;
  let maxTime = -Infinity;
  let minDate: string | undefined;
  let maxDate: string | undefined;
  let unparsed = false;
  for (const deck of decks) {
    const time = new Date(deck.date).getTime();
    if (Number.isNaN(time)) {
      unparsed = true;
      continue;
    }
    if (time < minTime) {
      minTime = time;
      minDate = deck.date;
    }
    if (time > maxTime) {
      maxTime = time;
      maxDate = deck.date;
    }
  }
  // An empty group, or one holding an unparseable date, reports no range.
  if (unparsed || minDate === undefined || maxDate === undefined) {
    return { minDate: undefined, maxDate: undefined };
  }
  return { minDate, maxDate };
};

const widen = (entry: ShardEntry | undefined, decks: readonly StoredDeck[], file: string, count: number): ShardEntry => {
  const range = dateRange(decks);
  if (!entry) return { file, count, ...range };
  return {
    file,
    count,
    minDate: new Date(range.minDate ?? Number.NaN) < new Date(entry.minDate ?? Number.NaN) ? range.minDate : entry.minDate,
    maxDate: new Date(range.maxDate ?? Number.NaN) > new Date(entry.maxDate ?? Number.NaN) ? range.maxDate : entry.maxDate,
  };
};

export const groupByShard = (decks: readonly StoredDeck[]): Map<string, StoredDeck[]> => {
  const groups = new Map<string, StoredDeck[]>();
  for (const deck of decks) {
    const id = shardIdForDate(deck.date);
    const group = groups.get(id);
    if (group) group.push(deck);
    else groups.set(id, [deck]);
  }
  return groups;
};

export const toLines = (decks: readonly StoredDeck[]): string =>
  decks.map((deck) => `${JSON.stringify(deck)}\n`).join("");

export const planDeckWrites = (dir: string, incoming: readonly StoredDeck[]) => {
  const manifest = readManifest(dir);
  const files: Record<string, string> = {};

  const batchIds = new Set<string>();
  for (const deck of incoming) {
    if (batchIds.has(deck.id)) throw new Error(`Deck ${deck.id} appears twice in one batch`);
    batchIds.add(deck.id);
  }

  for (const [id, group] of groupByShard(incoming)) {
    const existing = manifest.shards[id];
    const file = existing?.file ?? `${id}.ndjson`;
    const target = path.join(dir, file);
    // A target with no manifest entry is a shard the manifest does not know
    // about. Reading it would append to a file nothing points at, and
    // ignoring it would overwrite it, so refuse and let a verifier decide.
    if (!existing && fs.existsSync(target)) {
      throw new Error(
        `Shard ${id} exists at ${target} but the manifest has no entry for it; run store:verify before writing`
      );
    }
    const previousText = existing ? fs.readFileSync(target, "utf8") : "";
    const knownIds = new Set(parseLines(previousText).map((deck) => deck.id));
    const duplicate = group.find((deck) => knownIds.has(deck.id));
    if (duplicate) {
      throw new Error(duplicateDeckMessage(duplicate.id, id));
    }
    files[target] = previousText + toLines(group);
    manifest.shards[id] = widen(existing, group, file, (existing?.count ?? 0) + group.length);
  }

  files[path.join(dir, MANIFEST_FILE)] = `${JSON.stringify(manifest, null, 2)}\n`;
  return files;
};

const STAGING_SUFFIXES = [".tmp", ".tmp.owner", ".bak", ".created", ".committed"];

const isStagingName = (name: string): boolean => STAGING_SUFFIXES.some((suffix) => name.endsWith(suffix));

export const findStagingFiles = (dir: string, processed?: string): string[] => {
  const inStore = fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter(isStagingName)
        .sort()
        .map((name) => path.join(dir, name))
    : [];
  const besideProcessed = processed
    ? STAGING_SUFFIXES.flatMap((suffix) => {
        const file = `${processed}${suffix}`;
        return fs.existsSync(file) ? [file] : [];
      })
    : [];
  return [...inStore, ...besideProcessed];
};

export const interruptedWriteMessage = (stale: string[]): string =>
  `An interrupted write left staging files (${stale.join(", ")}); ` +
  "commit completion is unknown: do not restore or delete staging files; " +
  "keep the write blocked and inspect the store; afterwards run store:verify";

export const duplicateDeckMessage = (id: string, shard: string): string =>
  `Deck ${id} already exists in shard ${shard}`;

export const interruptedProcessedMessage = (base: string, suffix: string): string =>
  `interrupted processed-tournaments write: ${base}${suffix}`;

export interface StoreProblem {
  shard: string;
  message: string;
}

const verifyProcessedFile = (processed: string, hasShards: boolean): StoreProblem[] => {
  const problems: StoreProblem[] = [];
  const base = path.basename(processed);
  const parent = path.dirname(processed);
  for (const suffix of STAGING_SUFFIXES) {
    if (fs.existsSync(path.join(parent, `${base}${suffix}`))) {
      problems.push({ shard: base, message: interruptedProcessedMessage(base, suffix) });
    }
  }
  if (!fs.existsSync(processed)) {
    if (hasShards) {
      problems.push({ shard: base, message: "processed-tournaments.json is missing but the store holds shards" });
    }
  } else {
    try {
      const value = JSON.parse(fs.readFileSync(processed, "utf8")) as unknown;
      if (!Array.isArray(value)) {
        problems.push({ shard: base, message: "processed-tournaments.json is not an array" });
      } else {
        const entries: unknown[] = value;
        const ids = new Set<string>();
        for (const entry of entries) {
          if (
            typeof entry !== "object" ||
            entry === null ||
            !("id" in entry) ||
            typeof entry.id !== "string" ||
            !("date" in entry) ||
            typeof entry.date !== "string"
          ) {
            problems.push({ shard: base, message: "processed-tournaments.json has an invalid entry" });
            break;
          }
          if (ids.has(entry.id)) {
            problems.push({ shard: base, message: `duplicate processed tournament ${entry.id}` });
            break;
          }
          ids.add(entry.id);
        }
      }
    } catch {
      problems.push({ shard: base, message: "processed-tournaments.json is not readable JSON" });
    }
  }
  return problems;
};

export const verifyStore = (dir: string, options: { placement?: boolean; processedFile?: string } = {}): StoreProblem[] => {
  const manifest = readManifest(dir);
  const problems: StoreProblem[] = [];
  const seen = new Map<string, string>();
  for (const id of Object.keys(manifest.shards).sort()) {
    const entry = manifest.shards[id];
    const target = path.join(dir, entry.file);
    if (!fs.existsSync(target)) {
      problems.push({ shard: id, message: `missing file ${entry.file}` });
      continue;
    }
    const decks = readShard(dir, entry);
    if (decks.length !== entry.count) {
      problems.push({ shard: id, message: `manifest count ${entry.count} but file holds ${decks.length}` });
    }
    if (decks.length > 0) {
      const range = dateRange(decks);
      // readDecks picks shards by the manifest range, so it has to match the file.
      if (range.minDate !== entry.minDate || range.maxDate !== entry.maxDate) {
        problems.push({
          shard: id,
          message:
            `manifest dates ${entry.minDate} to ${entry.maxDate} but file holds ` +
            `${range.minDate} to ${range.maxDate}`,
        });
      }
    }
    for (const deck of decks) {
      const owner = seen.get(deck.id);
      if (owner) problems.push({ shard: id, message: `deck ${deck.id} also in shard ${owner}` });
      else seen.set(deck.id, id);
      const expected = options.placement ? shardIdForDate(deck.date) : id;
      if (expected !== id) {
        problems.push({ shard: id, message: `deck ${deck.id} dated ${deck.date} belongs in shard ${expected}` });
      }
    }
  }
  const tracked = new Set(Object.values(manifest.shards).map((entry) => entry.file));
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir).sort()) {
      if (name.endsWith(".ndjson") && !tracked.has(name)) {
        problems.push({ shard: name.slice(0, -".ndjson".length), message: `untracked shard file ${name}` });
      } else if (isStagingName(name)) {
        problems.push({ shard: name, message: `stray staging file ${name}` });
      }
    }
  }
  if (options.processedFile) {
    problems.push(...verifyProcessedFile(options.processedFile, Object.keys(manifest.shards).length > 0));
  }
  return problems;
};
