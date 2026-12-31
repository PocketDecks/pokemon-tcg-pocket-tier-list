const test = require("node:test");
const assert = require("node:assert/strict");
const {
  ARTEFACT_BASES,
  DEFAULT_WINDOW,
  PREMIUM_BASES,
  PREMIUM_WINDOWS,
  TRIMMED_BASES,
  TRIMMED_WINDOWS,
  WINDOW_IDS,
  WINDOW_LENGTH_DAYS,
  isPremiumWindow,
  windowArtefactName,
  windowDataFile,
} = require("../meta-windows.mjs");

void test("only the Supporter windows are premium", () => {
  assert.deepEqual(WINDOW_IDS.filter(isPremiumWindow), ["10d", "all"]);
  assert.equal(isPremiumWindow("30d"), false);
  assert.equal(isPremiumWindow("toString"), false);
});

void test("window model lists", () => {
  assert.deepEqual(WINDOW_IDS, ["10d", "20d", "30d", "all"]);
  assert.equal(DEFAULT_WINDOW, "30d");
  assert.deepEqual(PREMIUM_WINDOWS, ["10d", "all"]);
  assert.deepEqual(TRIMMED_WINDOWS, ["20d", "30d"]);
  assert.deepEqual(WINDOW_LENGTH_DAYS, { "10d": 10, "20d": 20, "30d": 30, all: null });
  assert.deepEqual(ARTEFACT_BASES, ["best-decks", "meta-share", "matchup-data"]);
  assert.deepEqual(PREMIUM_BASES, ["best-decks", "card-scores", "historical-trends", "matchup-data", "meta-share"]);
  assert.deepEqual(TRIMMED_BASES, ["meta-share"]);
});

void test("file names leave the default window un-suffixed", () => {
  assert.equal(windowDataFile("best-decks", "30d"), "best-decks.json");
  assert.equal(windowDataFile("best-decks", "20d"), "best-decks-20d.json");
  assert.equal(windowDataFile("meta-share", "all"), "meta-share-all.json");
  assert.equal(windowArtefactName("meta-share", "30d"), "meta-share-30d");
});
