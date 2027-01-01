// Removes non-standard tournaments from the deck store. It is a dry run by
// default; --apply rewrites each affected shard and the manifest. Removed
// tournaments stay in processed-tournaments.json, so the downloader never
// fetches them again and this is the only way to clear the stored ones.
import "../src/load-env-side-effect";
import fs from "node:fs";
import path from "node:path";
import { isMainModule } from "../src/utils/module-paths";
import {
  MANIFEST_FILE,
  findStagingFiles,
  interruptedWriteMessage,
  readManifest,
  readShard,
  toLines,
} from "../src/utils/deck-store";
import type { Manifest, StoredDeck } from "../src/utils/deck-store";
import { EXPANSION_RELEASE_DATE } from "../src/settings";
import type { Tournament } from "../src/utils/types";
import { decksDir, processedFile as defaultProcessedFile } from "../src/utils/data-paths";
import { fetchLimitless, mapWithConcurrency } from "../src/utils/limitless-client";
import {
  isStandardListing,
  nonStandardReason,
} from "../src/utils/tournament-format";
import type { TournamentDetails } from "../src/utils/tournament-format";
import { writeArtefacts } from "../src/utils/write-artifacts";
import { withStoreLock } from "../src/utils/store-lock";

export const CONCURRENCY = 3;
export const GAME = "POCKET";
export const LISTING_LIMIT = 10_000;

// The listing carries the format and the display fields the dry run prints.
interface ListingTournament extends Tournament {
  name?: string;
}

interface DetailsResponse extends TournamentDetails {
  name?: unknown;
  date?: unknown;
}

const isListingTournament = (value: unknown): value is ListingTournament =>
  typeof value === "object" &&
  value !== null &&
  "id" in value &&
  typeof value.id === "string" &&
  (!("name" in value) || value.name === undefined || typeof value.name === "string") &&
  (!("format" in value) || value.format === undefined || value.format === null || typeof value.format === "string") &&
  "date" in value &&
  typeof value.date === "string";

const isDetailsResponse = (value: unknown): value is DetailsResponse =>
  typeof value === "object" && value !== null;

export interface PurgeOptions {
  dir: string;
  apply?: boolean;
  checkpoint?: string;
}

export interface PurgeEntry {
  id: string;
  date: string;
  name: string;
  reason: string;
  deckCount: number;
}

interface ScopedShard {
  id: string;
  file: string;
  decks: StoredDeck[];
  // The raw text the shard held when it was read, kept to detect a write that
  // lands before the purge rewrites it.
  text: string;
}

// A deck id is `${tournament.id}-${deck.player}`, so the tournament id is the
// text before the first dash. A fixed slice would bake in the current id
// length, which is not part of the deck id contract.
export const tournamentIdOf = (deckId: string): string => {
  const dash = deckId.indexOf("-");
  return dash === -1 ? deckId : deckId.slice(0, dash);
};

// The shards readDecks would read for the current expansion, kept with their
// decks and their raw text so an affected shard can be rewritten and a
// concurrent write can be detected.
const readScopedShards = (dir: string): ScopedShard[] => {
  const manifest = readManifest(dir);
  const since = EXPANSION_RELEASE_DATE.getTime();
  return Object.keys(manifest.shards)
    .sort()
    .filter((id) => new Date(manifest.shards[id].maxDate ?? Number.NaN).getTime() >= since)
    .map((id) => {
      const entry = manifest.shards[id];
      const target = path.join(dir, entry.file);
      // The text is read before the decks, so a write between the two reads
      // leaves the snapshot older than the file and stops the purge.
      const text = fs.readFileSync(target, "utf8");
      return { id, file: entry.file, decks: readShard(dir, entry), text };
    });
};

// The raw text of a store file, or null when the file is absent.
const readFileText = (target: string): string | null =>
  fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null;

const dateRange = (decks: readonly StoredDeck[]) => {
  let minTime = Infinity;
  let maxTime = -Infinity;
  let minDate = "";
  let maxDate = "";
  for (const deck of decks) {
    const time = new Date(deck.date).getTime();
    if (Number.isNaN(time)) continue;
    if (time < minTime) {
      minTime = time;
      minDate = deck.date;
    }
    if (time > maxTime) {
      maxTime = time;
      maxDate = deck.date;
    }
  }
  return { minDate, maxDate };
};

const stringField = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

export const purgeNonStandardTournaments = async ({
  dir,
  apply = false,
  checkpoint,
}: PurgeOptions): Promise<PurgeEntry[]> => {
  const checkpointFile = checkpoint ?? (
    path.resolve(dir) === path.resolve(decksDir()) ? defaultProcessedFile() : undefined
  );
  // The snapshot is read under the lock, so a download cannot append between
  // the manifest read and the shard read. The lock comes off before the network
  // calls, which take minutes and would block every other writer.
  const { manifestText, shards } = withStoreLock(dir, () => ({
    manifestText: readFileText(path.join(dir, MANIFEST_FILE)),
    shards: readScopedShards(dir),
  }));

  const grouped = new Map<string, StoredDeck[]>();
  for (const deck of shards.flatMap((shard) => shard.decks)) {
    const id = tournamentIdOf(deck.id);
    const group = grouped.get(id);
    if (group) group.push(deck);
    else grouped.set(id, [deck]);
  }

  const listingResponse = await fetchLimitless("/tournaments", {
    limit: LISTING_LIMIT,
    game: GAME,
  });
  if (!Array.isArray(listingResponse)) throw new Error("tournaments response was not an array");
  const listingEntries: unknown[] = listingResponse;
  const listing = listingEntries.filter(isListingTournament);
  const listingById = new Map(listing.map((row) => [row.id, row]));

  const ids = [...grouped.keys()].sort();
  // A listing that already rejects the format fixes the reason on its own, so
  // only an id the listing omits or accepts needs a details request.
  const needsDetails = ids.filter((id) => {
    const listingRow = listingById.get(id);
    return !listingRow || isStandardListing(listingRow);
  });
  const detailsById = new Map<string, DetailsResponse>();
  await mapWithConcurrency(needsDetails, CONCURRENCY, async (id) => {
    const detailsResponse = await fetchLimitless(`/tournaments/${id}/details`);
    const details: DetailsResponse = isDetailsResponse(detailsResponse) ? detailsResponse : {};
    detailsById.set(id, details);
    return details;
  });

  const entries: PurgeEntry[] = [];
  for (const id of ids) {
    const listingRow = listingById.get(id);
    const details = detailsById.get(id) ?? {};
    // The id is merged in so a malformed details error names the tournament.
    // A tournament the listing omits counts by its details alone.
    const reason =
      listingRow && !isStandardListing(listingRow)
        ? `format ${listingRow.format}`
        : nonStandardReason({ ...details, id });
    if (!reason) continue;
    const group = grouped.get(id) ?? [];
    entries.push({
      id,
      date: listingRow?.date ?? stringField(details.date) ?? group[0]?.date ?? "",
      name: listingRow?.name ?? stringField(details.name) ?? "",
      reason,
      deckCount: group.length,
    });
  }

  for (const entry of entries) {
    console.log(
      `remove ${entry.id} ${entry.date} ${entry.name}: ${entry.reason} (${entry.deckCount} decks)`
    );
  }
  const totalDecks = entries.reduce((sum, entry) => sum + entry.deckCount, 0);
  console.log(`total ${entries.length} tournaments, ${totalDecks} decks`);

  if (!apply || entries.length === 0) return entries;

  const removed = new Set(entries.map((entry) => entry.id));
  const affected = shards
    .map((shard) => ({
      shard,
      kept: shard.decks.filter((deck) => !removed.has(tournamentIdOf(deck.id))),
    }))
    .filter(({ shard, kept }) => kept.length !== shard.decks.length);

  // A shard with nothing left would leave a manifest entry no file can fill,
  // so refuse before the first write.
  for (const { shard, kept } of affected) {
    if (kept.length === 0) {
      throw new Error(`Shard ${shard.id} would be emptied by the purge; nothing written`);
    }
  }

  // The snapshot is stale by the time the network phase ends, and the lock is
  // not held across that phase. The compare catches a write that landed during
  // it; the lock held over the compare and the write together stops a download
  // landing between the two.
  return withStoreLock(dir, () => {
    const stale = findStagingFiles(dir, checkpointFile);
    if (stale.length > 0) throw new Error(interruptedWriteMessage(stale));

    const manifest = readManifest(dir);
    const nextManifest: Manifest = { schema: 1, shards: { ...manifest.shards } };
    const files: Record<string, string> = {};

    for (const { shard, kept } of affected) {
      const range = dateRange(kept);
      nextManifest.shards[shard.id] = {
        file: shard.file,
        count: kept.length,
        minDate: range.minDate,
        maxDate: range.maxDate,
      };
      files[path.join(dir, shard.file)] = toLines(kept);
    }

    files[path.join(dir, MANIFEST_FILE)] = `${JSON.stringify(nextManifest, null, 2)}\n`;

    // The snapshot predates the network calls, so re-read every file the purge
    // read and refuse when any of them changed.
    const watched: { file: string; text: string | null }[] = [
      { file: MANIFEST_FILE, text: manifestText },
      ...shards.map((shard) => ({ file: shard.file, text: shard.text })),
    ];
    for (const { file, text } of watched) {
      if (readFileText(path.join(dir, file)) !== text) {
        throw new Error(`Deck store file ${file} changed while the purge was reading; nothing written`);
      }
    }

    writeArtefacts(files);

    return entries;
  });
};

const argument = (flag: string, fallback: string): string => {
  const index = process.argv.indexOf(flag);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
};

if (isMainModule(import.meta.url)) {
  try {
    await purgeNonStandardTournaments({
      dir: argument("--dir", decksDir()),
      apply: process.argv.includes("--apply"),
    });
  } catch (error: unknown) {
    console.error("Fatal error:", error);
    process.exit(1);
  }
}
