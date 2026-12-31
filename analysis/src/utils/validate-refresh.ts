import fs from "node:fs";
import path from "node:path";

import {
  EXPANSION_RELEASE_DATE,
  FLOOR_RAMP_DAYS,
  MIN_PUBLISHED_ARCHETYPES,
  MIN_PREVIOUS_ARCHETYPE_RATIO,
} from "../settings";
import {
  daysOfDataSince,
  rampedFloor,
  readPreviousArchetypeCount,
} from "./assert-publishable";
import { deckSlug } from "../../../src/app/deck-slug";
import { isPremiumWindow, WINDOW_IDS, windowArtefactName } from "../../../src/types/meta-windows";
import type { WindowId } from "../../../src/types/meta-windows";
import { isJsonObject } from "../../../src/app/json";

export const REFRESH_WINDOWS = WINDOW_IDS;
export type RefreshWindow = WindowId;

export interface WindowReport {
  window: RefreshWindow;
  archetypes: number;
  floor: number;
  previous: number | null;
}

export interface RefreshReport {
  windows: WindowReport[];
  notCompared: RefreshWindow[];
  union: number;
  images: number;
  missingImages: string[];
  orphanImages: string[];
  failures: string[];
}

const isNamedDeck = (value: unknown): value is { name: string } =>
  isJsonObject(value) && typeof value.name === "string";

const readDecks = (dir: string, window: RefreshWindow): { name: string }[] => {
  const file = path.join(dir, `${windowArtefactName("best-decks", window)}.json`);
  if (!fs.existsSync(file)) throw new Error(`missing ${file}`);
  const parsed: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(parsed)) throw new Error(`${file} must contain an array`);
  const decks: { name: string }[] = [];
  for (const entry of parsed) {
    if (!isNamedDeck(entry)) throw new Error(`${file} has a deck with no name`);
    decks.push(entry);
  }
  return decks;
};

const readPreviousCount = (
  previousDir: string | null,
  window: RefreshWindow
): number | null => {
  if (previousDir === null) return null;
  if (
    isPremiumWindow(window) &&
    !fs.existsSync(path.join(previousDir, `${windowArtefactName("best-decks", window)}.json`))
  ) {
    return null;
  }
  const bestDecksFile = path.join(previousDir, `${windowArtefactName("best-decks", window)}.json`);
  if (!fs.existsSync(bestDecksFile)) throw new Error(`missing ${bestDecksFile}`);
  return readPreviousArchetypeCount(
    bestDecksFile,
    path.join(previousDir, `${windowArtefactName("meta-share", window)}.json`),
    EXPANSION_RELEASE_DATE
  );
};

const readNewestDeckDate = (dataDir: string, premiumDir: string): string | null => {
  const metaFiles = [
    path.join(premiumDir, "meta-share-10d.json"),
    path.join(dataDir, "meta-share-30d.json"),
    path.join(premiumDir, "meta-share-all.json"),
  ];
  const dates = metaFiles
    .flatMap((file) => {
      if (!fs.existsSync(file)) return [];
      const parsed: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
      const value = isJsonObject(parsed) ? parsed.generatedAt : undefined;
      if (typeof value !== "string") throw new Error(`missing generatedAt in ${file}`);
      return [value];
    })
    .sort();
  const last = dates.at(-1);
  return last ? last.slice(0, 10) : null;
};

const readLegacyTrendDate = (dataDir: string): string | null => {
  const file = path.join(dataDir, "historical-trends.json");
  if (!fs.existsSync(file)) return null;
  const parsed: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(parsed)) throw new Error(`${file} must contain an array`);
  const dates = parsed
    .map((row) => (isJsonObject(row) && typeof row.date === "string" ? row.date : null))
    .filter((date): date is string => date !== null)
    .sort();
  if (dates.length === 0) return null;
  return dates.at(-1)?.slice(0, 10) ?? null;
};

export const validateRefresh = (
  dataDir: string,
  imagesDir: string,
  previousDir: string | null,
  premiumDir: string,
  previousRatio: number = MIN_PREVIOUS_ARCHETYPE_RATIO
): RefreshReport => {
  const failures: string[] = [];
  const windows: WindowReport[] = [];
  const union = new Set<string>();
  const newestDeckDate = readNewestDeckDate(dataDir, premiumDir) ?? readLegacyTrendDate(dataDir);
  const daysOfData = newestDeckDate === null ? null : daysOfDataSince(newestDeckDate, EXPANSION_RELEASE_DATE);

  for (const window of REFRESH_WINDOWS) {
    const decks = readDecks(isPremiumWindow(window) ? premiumDir : dataDir, window);
    for (const deck of decks) union.add(deck.name);

    const previous = readPreviousCount(previousDir, window);

    const configuredFloor =
      daysOfData === null
        ? MIN_PUBLISHED_ARCHETYPES[window]
        : rampedFloor(MIN_PUBLISHED_ARCHETYPES[window], daysOfData, FLOOR_RAMP_DAYS[window]);
    const previousFloor = previous === null ? 0 : Math.ceil(previous * previousRatio);
    const floor = Math.max(configuredFloor, previousFloor);
    windows.push({ window, archetypes: decks.length, floor, previous });
    if (decks.length < floor) {
      failures.push(
        `${window}: ${decks.length} archetypes, floor ${floor}` +
          (previous === null ? "" : ` (${previousRatio * 100}% of ${previous})`)
      );
    }
  }

  const defaultFile = path.join(dataDir, "best-decks.json");
  const defaultWindowFile = path.join(dataDir, "best-decks-30d.json");
  if (!fs.existsSync(defaultFile)) {
    failures.push("best-decks.json is missing");
  } else if (
    fs.readFileSync(defaultFile, "utf8") !== fs.readFileSync(defaultWindowFile, "utf8")
  ) {
    failures.push("best-decks.json differs from best-decks-30d.json");
  }

  const images = fs.existsSync(imagesDir)
    ? fs
        .readdirSync(imagesDir)
        .filter((name) => name.endsWith(".png"))
        .map((name) => name.slice(0, -4))
    : [];
  const imageSet = new Set(images);
  const slugs = new Set([...union].map(deckSlug));
  const missingImages = [...union].filter((name) => !imageSet.has(deckSlug(name))).sort();
  const orphanImages = images.filter((name) => !slugs.has(name)).sort();

  if (missingImages.length) {
    failures.push(`${missingImages.length} deck names have no OG image`);
  }
  if (orphanImages.length) {
    failures.push(`${orphanImages.length} OG images match no deck name`);
  }

  return {
    windows,
    notCompared: windows.flatMap((row) => (row.previous === null ? [row.window] : [])),
    union: union.size,
    images: images.length,
    missingImages,
    orphanImages,
    failures,
  };
};
