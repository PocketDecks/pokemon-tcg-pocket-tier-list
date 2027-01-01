import fs from "node:fs";
import path from "node:path";
import { vi } from "vitest";
import type { Deck } from "../utils/types";
import type { assertPublishable as AssertPublishableFn, readPreviousArchetypeCount as ReadPreviousArchetypeCountFn } from "../utils/assert-publishable";
import type { EXPANSION_RELEASE_DATE as ExpansionReleaseDateValue } from "../settings";

type AssertPublishableActual = {
  assertPublishable: typeof AssertPublishableFn;
  readPreviousArchetypeCount: typeof ReadPreviousArchetypeCountFn;
};
type SettingsActual = { EXPANSION_RELEASE_DATE: typeof ExpansionReleaseDateValue };
type FsModule = typeof fs;

const { writeArtefacts, stageOgImages, getDecks, withStoreLock, commit, discard, mkdirSync, PREMIUM_TEST_DIR, PREVIOUS_TEST_DIR, DECKS_TEST_DIR } = vi.hoisted(() => {
  const nodePath = process.getBuiltinModule("node:path");
  const nodeOs = process.getBuiltinModule("node:os");
  const base = nodePath.join(nodeOs.tmpdir(), "get-best-decks-premium");
  return ({
  mkdirSync: vi.fn(),
  PREMIUM_TEST_DIR: nodePath.join(base, "out"),
  PREVIOUS_TEST_DIR: nodePath.join(base, "premium-previous"),
  DECKS_TEST_DIR: nodePath.join(nodeOs.tmpdir(), "get-best-decks-store"),
  writeArtefacts: vi.fn(),
  stageOgImages: vi.fn(),
  getDecks: vi.fn(),
  withStoreLock: vi.fn(<T,>(_dir: string, fn: () => T): T => fn()),
  commit: vi.fn(),
  discard: vi.fn(),
  });
});

vi.mock("../load-env-side-effect", () => ({}));
vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<FsModule>();
  mkdirSync.mockImplementation((...args: Parameters<typeof actual.mkdirSync>) =>
    actual.mkdirSync(...args)
  );
  return { ...actual, default: { ...actual, mkdirSync }, mkdirSync };
});
vi.mock("../utils/premium-artefacts", async (importOriginal) => {
  const actual = await importOriginal<object>();
  return {
    ...actual,
    PREMIUM_DIR: PREMIUM_TEST_DIR,
    previousPremiumDir: () => PREVIOUS_TEST_DIR,
  };
});
vi.mock("../utils/premium-files", async (importOriginal) => {
  const actual = await importOriginal<object>();
  return {
    ...actual,
    inspectMainPremiumVersion: vi.fn<() => MainPremiumVersionStatus>(() => ({ status: "absent" })),
    resolveCanonicalMainRef: vi.fn(() => "refs/remotes/pocketdecks/main"),
  };
});
vi.mock("../utils/write-artifacts", () => ({ writeArtefacts }));
vi.mock("../utils/data-paths", () => ({ decksDir: () => DECKS_TEST_DIR }));
vi.mock("../utils/store-lock", () => ({ withStoreLock }));
vi.mock("../utils/generate-og-images", () => ({ stageOgImages }));
vi.mock("../utils/get-decks", () => ({ default: getDecks }));
vi.mock("../utils/assert-publishable", async (importOriginal) => {
  const actual = await importOriginal<AssertPublishableActual>();
  return {
    ...actual,
    assertPublishable: vi.fn(actual.assertPublishable),
    readPreviousArchetypeCount: vi.fn(() => null),
  };
});
// EXPANSION_RELEASE_DATE comes from the installed card package, so a package
// bump would move the day count the gate receives. Pin the date here so the
// expectation is derived from this file.
vi.mock("../settings", async (importOriginal) => {
  const actual = await importOriginal<object>();
  return { ...actual, EXPANSION_RELEASE_DATE: MOCKED_RELEASE_DATE };
});

import { run } from "../get-best-decks";
import { freeDeckNames } from "../../../src/app/free-tier";
import { UNMATCHED_DECK } from "../utils/get-deck-name";
import { assertPublishable, daysOfDataSince, readPreviousArchetypeCount } from "../utils/assert-publishable";
import { EXPANSION_RELEASE_DATE } from "../settings";
import {
  PREMIUM_ARTEFACT_NAMES,
  premiumVersion,
  renderDataVersion,
  snapshotPremiumVersion,
} from "../utils/premium-artefacts";
import {
  inspectMainPremiumVersion,
  resolveCanonicalMainRef,
} from "../utils/premium-files";
import type { MainPremiumVersionStatus } from "../utils/premium-files";
import { isJsonObject } from "../../../src/app/json";
import { errorOf, jsonObjectOf } from "./test-values";

const { MOCKED_RELEASE_DATE } = vi.hoisted(() => ({
  MOCKED_RELEASE_DATE: new Date("2026-08-20T00:00:00.000Z"),
}));

const NOW = new Date("2026-09-24T12:00:00.000Z");
const DECK_DATE = "2026-09-23T02:00:00.000Z";
const ARCHETYPES = 40;
const OPPONENTS = 30;
const names = Array.from({ length: ARCHETYPES }, (_, index) => `arch-${index}`);

const premiumGeneration = (count30d: number, countAll: number, label: string) => {
  const files = Object.fromEntries(PREMIUM_ARTEFACT_NAMES.map((name) => [name, "[]"]));
  files["best-decks-10d"] = JSON.stringify(Array.from({ length: count30d }, (_, index) => ({ name: `${label}-10d-${index}` })));
  files["best-decks-all"] = JSON.stringify(Array.from({ length: countAll }, (_, index) => ({ name: `${label}-all-${index}` })));
  files["meta-share-10d"] = JSON.stringify({ generatedAt: DECK_DATE, decks: [] });
  files["meta-share-all"] = JSON.stringify({ generatedAt: DECK_DATE, decks: [] });
  return files;
};

const DEFAULT_BASELINE = premiumGeneration(30, 35, "default-baseline");
const DEFAULT_VERSION = premiumVersion(DEFAULT_BASELINE);

const writePremiumGeneration = (dir: string, files: Record<string, string>): void => {
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, `${name}.json`), content);
  }
};

interface WrittenFiles {
  [path: string]: string;
}

const writtenFiles = (call = 0): WrittenFiles => {
  const value: unknown = writeArtefacts.mock.calls[call][0];
  if (!isJsonObject(value)) throw new Error("expected artefact files");
  const files: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== "string") throw new Error("expected artefact content");
    files[key] = entry;
  }
  return files;
};

const stagedDecks = (call = 0): { slug: string }[] => {
  const value: unknown = stageOgImages.mock.calls[call][0];
  if (!Array.isArray(value)) throw new Error("expected staged decks");
  const entries: unknown[] = value;
  return entries.map((entry) => {
    if (!isJsonObject(entry) || typeof entry.slug !== "string") throw new Error("expected a staged deck");
    return { slug: entry.slug };
  });
};

const makeDecks = (date = DECK_DATE): Deck[] =>
  names.map((name, index) => {
    const opponents = Array.from(
      { length: OPPONENTS },
      (_, offset) => names[(index + 1 + offset) % ARCHETYPES]
    );
    return {
      id: `deck-${index}`,
      name,
      cards: [{ name: `Card ${index}`, count: 2, set: "A1", number: String(index + 1) }],
      pokemon: 2,
      differentPokemon: 1,
      winCount: 18,
      lossCount: 12,
      totalGames: 30,
      date,
      tournamentExPercent: 0.5,
      noTrainerPercent: 0,
      wins: opponents.flatMap((opponent) => [opponent, opponent, opponent]),
      losses: opponents.flatMap((opponent) => [opponent, opponent]),
    };
  });

describe("run", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fs.rmSync(PREVIOUS_TEST_DIR, { recursive: true, force: true });
    snapshotPremiumVersion(DEFAULT_BASELINE, DEFAULT_VERSION, PREMIUM_TEST_DIR);
    vi.mocked(inspectMainPremiumVersion).mockReturnValue({ status: "found", version: DEFAULT_VERSION });
    vi.mocked(withStoreLock).mockImplementation((_dir, fn) => fn());
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    stageOgImages.mockImplementation(async (decks: { slug: string }[]) => ({
      slugs: decks.map((deck) => deck.slug),
      commit,
      discard,
    }));
    getDecks.mockReturnValue(makeDecks());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    fs.rmSync(PREVIOUS_TEST_DIR, { recursive: true, force: true });
  });

  it("writes every artefact together and then publishes the staged images", async () => {
    await run();

    expect(writeArtefacts).toHaveBeenCalledTimes(1);
    const files = writtenFiles();
    expect(Object.keys(files)).toHaveLength(28);
    for (const name of [
      "../public/data/best-decks.json",
      "../public/data/best-decks-30d.json",
      "../public/data/best-decks-20d.json",
      "../public/data/card-scores.json",
      "../public/data/historical-trends.json",
      "../src/app/last-updated.ts",
    ]) {
      expect(files).toHaveProperty([name]);
    }
    const bestDecks: unknown = JSON.parse(files["../public/data/best-decks.json"]);
    if (!Array.isArray(bestDecks)) throw new Error("best-decks.json must be an array");
    expect(bestDecks).toHaveLength(ARCHETYPES);
    expect(bestDecks.every((deck: { powerScore: number | null }) => deck.powerScore !== null)).toBe(true);
    expect(Object.keys(JSON.parse(files["../public/data/historical-trends.json"])[0])).toHaveLength(7);
    expect(files["../src/app/last-updated.ts"]).toContain("2026-09-24T12:00:00.000Z");
    expect(commit).toHaveBeenCalledTimes(1);
    expect(discard).not.toHaveBeenCalled();
  });

  it("keeps scores and the premium version stable when only the run date changes", async () => {
    const settings = await vi.importActual<SettingsActual>("../settings");
    const firstRun = new Date(settings.EXPANSION_RELEASE_DATE.getTime() + 24 * 60 * 60 * 1000);
    const secondRun = new Date(firstRun.getTime() + 6 * 24 * 60 * 60 * 1000);
    getDecks.mockReturnValue(makeDecks(firstRun.toISOString()));
    vi.setSystemTime(firstRun);

    await run();
    const first = writtenFiles();
    vi.setSystemTime(secondRun);
    await run();
    const second = writtenFiles(1);

    expect(second["../public/data/best-decks-20d.json"]).toBe(
      first["../public/data/best-decks-20d.json"]
    );
    expect(second["../public/data/card-scores.json"]).toBe(
      first["../public/data/card-scores.json"]
    );
    expect(second["../public/data/data-version.json"]).toBe(
      first["../public/data/data-version.json"]
    );
  });

  it("keeps the 10d and all-time artefacts out of the public data directory", async () => {
    await run();

    const files = writtenFiles();
    const publicKeys = Object.keys(files).filter((key) => key.startsWith("../public/data/"));
    expect(publicKeys.filter((key) => /-(10d|all).json$/.test(key))).toEqual([]);
    expect(publicKeys).toHaveLength(14);
  });

  it("publishes every deck's matchup rows and movement only for the ten free decks of each window", async () => {
    await run();

    const files = writtenFiles();
    for (const [suffix, window] of [["", "30d"], ["-20d", "20d"], ["-30d", "30d"]]) {
      const ranked = JSON.parse(files[`../public/data/best-decks-${window}.json`]);
      const free = freeDeckNames(ranked);
      const matchups = JSON.parse(files[`../public/data/matchup-data${suffix}.json`]);
      const share = jsonObjectOf(files[`../public/data/meta-share${suffix}.json`]);
      const shareDecks = share.decks;
      if (!Array.isArray(shareDecks)) throw new Error("expected meta share decks");

      expect(free.size).toBe(10);
      expect(Object.keys(matchups)).toHaveLength(ARCHETYPES);
      for (const [name, rows] of Object.entries<{ name: string }[]>(matchups)) {
        expect(rows.length, name).toBeGreaterThan(1);
      }
      expect(shareDecks).toHaveLength(ARCHETYPES);
      for (const entry of shareDecks) {
        if (!isJsonObject(entry) || typeof entry.name !== "string") throw new Error("expected a meta share deck");
        const keys = Object.keys(entry);
        if (free.has(entry.name)) expect(keys).toContain("delta");
        else expect(keys).toEqual(["name", "share", "windowGames"]);
      }
    }
  });

  it("keeps the full 10d meta share in the premium directory and no 10d matchups", async () => {
    await run();

    const files = writtenFiles();
    for (const window of ["10d"]) {
      expect(files).toHaveProperty([path.join(PREMIUM_TEST_DIR, `matchup-data-${window}.json`)]);
      const share = jsonObjectOf(files[path.join(PREMIUM_TEST_DIR, `meta-share-${window}.json`)]);
      const shareDecks = share.decks;
      if (!Array.isArray(shareDecks)) throw new Error("expected meta share decks");

      for (const entry of shareDecks) {
        if (!isJsonObject(entry)) throw new Error("expected a meta share deck");
        expect(Object.keys(entry)).toContain("delta");
      }
    }
  });

  it("writes the premium artefacts to the premium directory", async () => {
    await run();

    const files = writtenFiles();
    const premiumKeys = Object.keys(files).filter((key) => !key.startsWith("../"));
    expect(premiumKeys.sort()).toEqual(
      PREMIUM_ARTEFACT_NAMES.map((name) => path.join(PREMIUM_TEST_DIR, `${name}.json`)).sort()
    );
    expect(mkdirSync).toHaveBeenCalledWith(PREMIUM_TEST_DIR, { recursive: true });
    expect(mkdirSync.mock.invocationCallOrder[0]).toBeLessThan(
      writeArtefacts.mock.invocationCallOrder[0]
    );
  });

  it("publishes a data version that matches the premium artefacts", async () => {
    await run();

    const files = writtenFiles();
    const premium = Object.fromEntries(
      PREMIUM_ARTEFACT_NAMES.map((name) => [name, files[path.join(PREMIUM_TEST_DIR, `${name}.json`)]])
    );
    expect(files["../public/data/data-version.json"]).toBe(
      renderDataVersion(premiumVersion(premium))
    );
  });

  it("writes the premium deck slug list beside the other frontend data", async () => {
    await run();

    const files = writtenFiles();
    expect(files["../src/data/premium-deck-slugs.json"]).toBe("{}\n");
  });

  it("lists a deck only the premium windows offer, by name and window", async () => {
    getDecks.mockReturnValue([
      ...makeDecks(),
      ...makeDecks("2026-08-21T02:00:00.000Z")
        .slice(0, 1)
        .map((deck) => ({ ...deck, id: "old-deck", name: "old-arch" })),
    ]);

    await run();

    const files = writtenFiles();
    expect(JSON.parse(files["../src/data/premium-deck-slugs.json"])).toEqual({
      "old-arch": ["all"],
    });
  });

  it("stages an image for a deck only the premium windows offer", async () => {
    getDecks.mockReturnValue([
      ...makeDecks(),
      ...makeDecks("2026-08-21T02:00:00.000Z")
        .slice(0, 1)
        .map((deck) => ({ ...deck, id: "old-deck", name: "old-arch" })),
    ]);

    await run();

    const staged = stagedDecks();
    expect(staged.map((deck) => deck.slug)).toContain("old-arch");
  });

  it("stages one image per archetype before anything is written", async () => {
    await run();

    const staged = stagedDecks();
    expect(staged.map((deck) => deck.slug).sort()).toEqual([...names].sort());
    expect(stageOgImages.mock.invocationCallOrder[0]).toBeLessThan(
      writeArtefacts.mock.invocationCallOrder[0]
    );
  });

  it("refuses stale data, writes nothing and discards the staged images", async () => {
    vi.setSystemTime(new Date("2026-10-12T12:00:00.000Z"));

    const failure = errorOf(await run().catch((error: unknown) => error));

    expect(failure.message).toContain("newest deck is 19.4 days old, the limit is 7");
    expect(writeArtefacts).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
    expect(discard).toHaveBeenCalledTimes(1);
  });

  it("discards the staged images when writing fails", async () => {
    writeArtefacts.mockImplementationOnce(() => {
      throw new Error("disk full");
    });

    await expect(run()).rejects.toThrow("disk full");

    expect(commit).not.toHaveBeenCalled();
    expect(discard).toHaveBeenCalledTimes(1);
  });

  it("keeps published images when releasing the store lock fails", async () => {
    vi.mocked(withStoreLock).mockImplementationOnce((_dir, fn) => fn());
    vi.mocked(withStoreLock).mockImplementationOnce((_dir, fn) => {
      fn();
      throw new Error("lock release failed");
    });

    await expect(run()).rejects.toThrow("lock release failed");

    expect(writeArtefacts).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(discard).not.toHaveBeenCalled();
  });

  it("stops before staging when a list names a card the card database lacks", async () => {
    const decks = makeDecks();
    decks[0].cards = [{ name: "Ghost", count: 2, set: "A1", number: "9999" }];
    getDecks.mockReturnValue(decks);

    await expect(run()).rejects.toThrow("Card not found in API: a1-9999");

    expect(stageOgImages).not.toHaveBeenCalled();
  });

  it("asks the OG writer to retain the rendered set on a failed swap", async () => {
    await run();

    expect(commit).toHaveBeenCalledWith({ retainOnFailure: true });
  });

  it("says the JSON is published when the image swap fails after the write", async () => {
    commit.mockImplementationOnce(() => {
      throw new Error("rename failed");
    });

    await expect(run()).rejects.toThrow(
      "The JSON artefacts are published but the OG images are not: rename failed"
    );
    expect(writeArtefacts).toHaveBeenCalledTimes(1);
    expect(discard).not.toHaveBeenCalled();
  });

  it("refuses a run whose unmatched bucket passes the share limit", async () => {
    const bucket = Array.from({ length: 20 }, (_, index) => ({
      ...makeDecks()[0],
      id: `unmatched-${index}`,
      name: UNMATCHED_DECK,
      wins: [],
      losses: [],
    }));
    getDecks.mockReturnValue([...makeDecks(), ...bucket]);

    const failure = errorOf(await run().catch((error: unknown) => error));

    expect(failure.message).toContain(
      "20 decks matched no listing, 33.3% of the qualified games in 30d, the limit is 25%"
    );
    expect(writeArtefacts).not.toHaveBeenCalled();
    expect(discard).toHaveBeenCalledTimes(1);
  });

  it("reads each window's previous count against the current release and the premium baseline", async () => {
    await run();

    const baseline = path.join(PREVIOUS_TEST_DIR, DEFAULT_VERSION);
    expect(vi.mocked(readPreviousArchetypeCount).mock.calls).toEqual([
      [
        path.join(baseline, "best-decks-10d.json"),
        path.join(baseline, "meta-share-10d.json"),
        EXPANSION_RELEASE_DATE,
      ],
      ...["20d", "30d"].map((window) => [
        `../public/data/best-decks-${window}.json`,
        `../public/data/meta-share-${window}.json`,
        EXPANSION_RELEASE_DATE,
      ]),
      [
        path.join(baseline, "best-decks-all.json"),
        path.join(baseline, "meta-share-all.json"),
        EXPANSION_RELEASE_DATE,
      ],
    ]);
  });

  it("treats a premium window with no previous archetype count as a first run", async () => {
    await expect(run()).resolves.toBeUndefined();

    const windows = vi.mocked(assertPublishable).mock.calls[0][0].windows;
    expect(windows.filter((window) => ["10d", "all"].includes(window.id)).map((window) => window.previousArchetypeCount)).toEqual([null, null]);
    expect(writeArtefacts).toHaveBeenCalledTimes(1);
  });

  it("compares premium windows against the complete main snapshot", async () => {
    const actual = await vi.importActual<AssertPublishableActual>(
      "../utils/assert-publishable"
    );
    const fs = await vi.importActual<FsModule>("node:fs");
    fs.rmSync(PREVIOUS_TEST_DIR, { recursive: true, force: true });
    const main = premiumGeneration(30, 35, "main");
    const version = premiumVersion(main);
    snapshotPremiumVersion(main, version, PREMIUM_TEST_DIR);
    vi.mocked(inspectMainPremiumVersion).mockReturnValue({ status: "found", version });
    const reader = vi.mocked(readPreviousArchetypeCount);
    reader.mockImplementation((best, meta, release) =>
      best.startsWith(PREVIOUS_TEST_DIR)
        ? actual.readPreviousArchetypeCount(best, meta, release)
        : null
    );

    try {
      await expect(run()).resolves.toBeUndefined();
    } finally {
      reader.mockImplementation(() => null);
      fs.rmSync(PREVIOUS_TEST_DIR, { recursive: true, force: true });
    }

    const windows = vi.mocked(assertPublishable).mock.calls[0][0].windows;
    expect(windows.find((window) => window.id === "10d")?.previousArchetypeCount).toBe(30);
    expect(windows.find((window) => window.id === "all")?.previousArchetypeCount).toBe(35);
  });

  it("uses the fetched main snapshot instead of the divergent local premium generation", async () => {
    const actual = await vi.importActual<AssertPublishableActual>("../utils/assert-publishable");
    const fs = await vi.importActual<FsModule>("node:fs");
    fs.rmSync(PREVIOUS_TEST_DIR, { recursive: true, force: true });
    fs.rmSync(PREMIUM_TEST_DIR, { recursive: true, force: true });
    const main = premiumGeneration(31, 34, "main");
    const local = premiumGeneration(8, 9, "local");
    const mainVersion = premiumVersion(main);
    const localVersion = premiumVersion(local);
      expect(localVersion).not.toBe(mainVersion);
    writePremiumGeneration(PREMIUM_TEST_DIR, local);
    writePremiumGeneration(PREVIOUS_TEST_DIR, local);
    snapshotPremiumVersion(main, mainVersion, PREMIUM_TEST_DIR);
    vi.mocked(inspectMainPremiumVersion).mockReturnValue({ status: "found", version: mainVersion });
    vi.mocked(readPreviousArchetypeCount).mockImplementation((best, meta, release) =>
      best.startsWith(PREVIOUS_TEST_DIR) ? actual.readPreviousArchetypeCount(best, meta, release) : 17
    );

    try {
      await expect(run()).resolves.toBeUndefined();
    } finally {
      vi.mocked(readPreviousArchetypeCount).mockImplementation(() => null);
      fs.rmSync(PREVIOUS_TEST_DIR, { recursive: true, force: true });
      fs.rmSync(PREMIUM_TEST_DIR, { recursive: true, force: true });
    }

    const windows = vi.mocked(assertPublishable).mock.calls[0][0].windows;
    expect(windows.find((window) => window.id === "10d")?.previousArchetypeCount).toBe(31);
    expect(windows.find((window) => window.id === "all")?.previousArchetypeCount).toBe(34);
    expect(windows.filter((window) => ["20d", "30d"].includes(window.id)).map((window) => window.previousArchetypeCount)).toEqual([17, 17]);
  });

  it("treats a missing local snapshot as a first publish instead of refusing", async () => {
    const fs = await vi.importActual<FsModule>("node:fs");
    fs.rmSync(PREVIOUS_TEST_DIR, { recursive: true, force: true });
    fs.rmSync(PREMIUM_TEST_DIR, { recursive: true, force: true });
    const local = premiumGeneration(8, 9, "local");
    writePremiumGeneration(PREMIUM_TEST_DIR, local);
    writePremiumGeneration(PREVIOUS_TEST_DIR, local);
    vi.mocked(inspectMainPremiumVersion).mockReturnValue({ status: "found", version: "0123456789abcdef" });

    try {
      await expect(run()).resolves.toBeUndefined();
    } finally {
      fs.rmSync(PREVIOUS_TEST_DIR, { recursive: true, force: true });
      fs.rmSync(PREMIUM_TEST_DIR, { recursive: true, force: true });
    }

    const windows = vi.mocked(assertPublishable).mock.calls[0][0].windows;
    expect(windows.filter((window) => ["10d", "all"].includes(window.id)).map((window) => window.previousArchetypeCount)).toEqual([null, null]);
    expect(writeArtefacts).toHaveBeenCalledTimes(1);
  });

  it("treats a canonical main with no committed version as a first publish", async () => {
    vi.mocked(inspectMainPremiumVersion).mockReturnValue({ status: "absent" });

    await expect(run()).resolves.toBeUndefined();

    const windows = vi.mocked(assertPublishable).mock.calls[0][0].windows;
    expect(windows.filter((window) => ["10d", "all"].includes(window.id)).map((window) => window.previousArchetypeCount)).toEqual([null, null]);
    expect(writeArtefacts).toHaveBeenCalledTimes(1);
  });

  it("refuses when the canonical main remote cannot be resolved", async () => {
    vi.mocked(resolveCanonicalMainRef).mockReturnValueOnce(undefined);

    const failure = errorOf(await run().catch((error: unknown) => error));
    expect(failure).toBeInstanceOf(Error);
    expect(failure.message).toMatch(/cannot resolve the canonical main remote/);
    expect(failure.message).not.toMatch(/--previous-ref/);
    expect(writeArtefacts).not.toHaveBeenCalled();
    expect(discard).toHaveBeenCalledTimes(1);
  });

  it("refuses an unreadable canonical main version", async () => {
    vi.mocked(inspectMainPremiumVersion).mockReturnValue({
      status: "unreadable",
      reason: "exit status 128",
    });

    const failure = errorOf(await run().catch((error: unknown) => error));
    expect(failure.message).toMatch(/refusing to publish against an unreadable baseline/);
    expect(failure.message).toContain(
      "Fetch the canonical remote's main, or repair public/data/data-version.json on main"
    );
    expect(writeArtefacts).not.toHaveBeenCalled();
    expect(discard).toHaveBeenCalledTimes(1);
  });

  it("passes the days of data since the release to the gate", async () => {
    await run();

    expect(vi.mocked(assertPublishable).mock.calls[0][0].daysOfData).toBe(
      daysOfDataSince(DECK_DATE, MOCKED_RELEASE_DATE)
    );
  });

  it("uses the newest deck for the ramp and the newest qualified deck for freshness", async () => {
    const newestUnqualified = {
      ...makeDecks()[0],
      id: "newest-unqualified",
      date: "2026-09-24T00:00:00.000Z",
      winCount: 0,
      lossCount: 30,
      wins: [],
      losses: [],
    };
    getDecks.mockReturnValue([...makeDecks(), newestUnqualified]);

    await run();

    const input = vi.mocked(assertPublishable).mock.calls[0][0];
    expect(input.daysOfData).toBe(
      daysOfDataSince(newestUnqualified.date, MOCKED_RELEASE_DATE)
    );
    expect(input.newestDeckDate).toBe(DECK_DATE);
  });
});
