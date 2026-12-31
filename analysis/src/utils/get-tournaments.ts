import fs from "node:fs";
import { Tournament } from "./types";
import { MIN_PLAYERS_IN_TOURNAMENT } from "../settings";
import { processedFile } from "./data-paths";
import { fetchLimitless } from "./limitless-client";
import { isStandardListing } from "./tournament-format";

const GAME = "POCKET";

interface ProcessedTournament {
  id: string;
}

const isProcessedTournament = (value: unknown): value is ProcessedTournament =>
  typeof value === "object" &&
  value !== null &&
  "id" in value &&
  typeof value.id === "string";

const readProcessedFile = (): ProcessedTournament[] => {
  const parsed: unknown = JSON.parse(fs.readFileSync(processedFile(), "utf8"));
  if (!Array.isArray(parsed)) {
    throw new Error(`${processedFile()} must contain an array`);
  }
  const processed: ProcessedTournament[] = [];
  for (const entry of parsed) {
    if (!isProcessedTournament(entry)) {
      throw new Error(`${processedFile()} must contain tournaments with string ids`);
    }
    processed.push(entry);
  }
  return processed;
};

const readProcessedTournaments = (): ProcessedTournament[] => {
  if (!fs.existsSync(processedFile())) return [];
  for (let read = 0; read < 2; read += 1) {
    try {
      return readProcessedFile();
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
      if (code !== "ENOENT") throw error;
    }
  }
  return [];
};

export interface TournamentFilter {
  // Keeps tournaments dated at or after this instant.
  since?: Date;
  processed?: readonly unknown[];
}

// Lists unprocessed tournaments with enough players to count.
const isTournament = (value: unknown): value is Tournament =>
  typeof value === "object" &&
  value !== null &&
  "id" in value &&
  typeof value.id === "string" &&
  (!("players" in value) || value.players === undefined || typeof value.players === "number") &&
  (!("format" in value) || value.format === undefined || value.format === null || typeof value.format === "string") &&
  (!("date" in value) || value.date === undefined || typeof value.date === "string");

export const getTournaments = async ({ since, processed }: TournamentFilter = {}) => {
  const response = await fetchLimitless("/tournaments", {
    limit: 10_000,
    game: GAME,
  });
  if (!Array.isArray(response)) throw new Error("tournaments response was not an array");
  const entries: unknown[] = response;
  const tournaments = entries.filter(isTournament);
  const processedTournamentIds = new Set(
    (processed ?? readProcessedTournaments()).map((entry) => {
      if (!isProcessedTournament(entry)) throw new Error("processed tournaments must have string ids");
      return entry.id;
    })
  );
  // The API pages its listing, so an id can arrive twice. The downloader
  // checkpoints by appending, so a repeat would download a tournament twice
  // and then trip the duplicate guard in planDeckWrites.
  const seen = new Set<string>();
  return tournaments.filter((tournament) => {
    // The listing format decides rule 1; a custom or no-ex event is not the meta.
    if (!isStandardListing(tournament)) return false;
    if (!tournament.players || tournament.players < MIN_PLAYERS_IN_TOURNAMENT) return false;
    if (since && !(Date.parse(tournament.date) >= since.getTime())) return false;
    if (processedTournamentIds.has(tournament.id)) return false;
    if (seen.has(tournament.id)) return false;
    seen.add(tournament.id);
    return true;
  });
};
