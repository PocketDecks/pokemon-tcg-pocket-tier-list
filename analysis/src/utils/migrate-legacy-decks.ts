import fs from "node:fs";
import { planDeckWrites, readManifest, verifyStore } from "./deck-store";
import type { StoreProblem } from "./deck-store";
import { writeArtefacts } from "./write-artifacts";
import type { Deck } from "./types";
import { isJsonObject } from "../../../src/app/json";

export interface MigrationResult {
  legacy: number;
  stored: number;
  perShard: Record<string, number>;
  problems: StoreProblem[];
}

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

type LegacyDeck = Omit<Deck, "name"> & { name?: string };

const isLegacyDeck = (value: unknown): value is LegacyDeck =>
  isJsonObject(value) &&
  typeof value.id === "string" &&
  value.id !== "" &&
  (value.name === undefined || typeof value.name === "string") &&
  Array.isArray(value.cards) &&
  typeof value.pokemon === "number" &&
  typeof value.differentPokemon === "number" &&
  typeof value.winCount === "number" &&
  typeof value.lossCount === "number" &&
  typeof value.totalGames === "number" &&
  typeof value.date === "string" &&
  !Number.isNaN(new Date(value.date).getTime()) &&
  typeof value.tournamentExPercent === "number" &&
  typeof value.noTrainerPercent === "number" &&
  isStringArray(value.wins) &&
  isStringArray(value.losses);

export const migrateLegacyDecks = (from: string, to: string): MigrationResult => {
  if (!fs.existsSync(from)) throw new Error(`Legacy decks file not found: ${from}`);
  if (Object.keys(readManifest(to).shards).length > 0) {
    throw new Error(`${to} already holds a migrated store; refusing to overwrite`);
  }

  const parsed: unknown = JSON.parse(fs.readFileSync(from, "utf8"));
  if (!Array.isArray(parsed)) throw new Error(`${from} must contain an array`);

  // planDeckWrites shards by date and keys by id, so a row missing either
  // fails deep inside the write with no way to find the bad row.
  const decks: LegacyDeck[] = [];
  parsed.forEach((row: unknown, index: number) => {
    const record = typeof row === "object" && row !== null ? row : undefined;
    const id = record && "id" in record && typeof record.id === "string" && record.id !== "" ? record.id : undefined;
    if (id === undefined) {
      throw new Error(`${from}: row ${index} has no string id`);
    }
    if (
      !record ||
      !("date" in record) ||
      typeof record.date !== "string" ||
      Number.isNaN(new Date(record.date).getTime())
    ) {
      throw new Error(`${from}: row ${index} (${id}) has no valid date`);
    }
    if (!isLegacyDeck(row)) throw new Error(`${from}: row ${index} is not a valid deck`);
    decks.push(row);
  });

  fs.mkdirSync(to, { recursive: true });
  writeArtefacts(planDeckWrites(to, decks));

  const manifest = readManifest(to);
  const perShard = Object.fromEntries(
    Object.keys(manifest.shards)
      .sort()
      .map((id) => [id, manifest.shards[id].count])
  );
  const stored = Object.values(perShard).reduce((sum, count) => sum + count, 0);
  const problems = verifyStore(to, { placement: true });
  if (stored !== decks.length) {
    problems.push({ shard: "*", message: `legacy file holds ${decks.length} decks but the store holds ${stored}` });
  }
  return { legacy: decks.length, stored, perShard, problems };
};
