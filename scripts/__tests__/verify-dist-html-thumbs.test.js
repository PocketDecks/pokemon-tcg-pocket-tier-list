const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const test = require("node:test");
const assert = require("node:assert");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { loadThumbDecks, findMissingCardThumbs } = require("../verify-dist-html/thumbs");

const writeJson = (dir, name, value) => {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  fs.writeFileSync(path.join(dir, name), JSON.stringify(value));
};

const cardIdsOf = (decks, name) => {
  const deck = decks.find((row) => row.name === name);
  return (deck?.lists ?? []).flatMap((list) => list.cards.map((ref) => ref.split(":")[1]));
};

void test("loads alternate-window decks from the configured data directory", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "thumb-data-"));
  writeJson(dataDir, "best-decks.json", [
    { name: "base-deck", lists: [{ cards: ["1:a1-001"] }] },
  ]);
  writeJson(dataDir, "best-decks-10d.json", [
    { name: "window-deck", lists: [{ cards: ["2:b2-002"] }] },
  ]);

  const decks = loadThumbDecks(dataDir);

  assert.deepStrictEqual(cardIdsOf(decks, "base-deck"), ["a1-001"]);
  assert.deepStrictEqual(cardIdsOf(decks, "window-deck"), ["b2-002"]);
});

void test("keeps every list for a repeated deck name across windows", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "thumb-data-"));
  writeJson(dataDir, "best-decks.json", [
    { name: "repeat-deck", lists: [{ cards: ["1:a1-001"] }] },
  ]);
  writeJson(dataDir, "best-decks-30d.json", [
    { name: "repeat-deck", lists: [{ cards: ["1:pa-007"] }] },
  ]);

  const decks = loadThumbDecks(dataDir);

  assert.deepStrictEqual(cardIdsOf(decks, "repeat-deck").sort(), ["a1-001", "pa-007"]);
  const missing = findMissingCardThumbs(dataDir, decks);
  assert.ok(missing.includes("pa-007-120"), missing.join(","));
  assert.ok(missing.includes("pa-007-240"), missing.join(","));
});

void test("includes hub variant core cards in the thumbnail inventory", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "thumb-data-"));
  writeJson(dataDir, "best-decks.json", [
    { name: "base-deck", lists: [{ cards: ["1:a1-001"] }] },
  ]);
  writeJson(dataDir, "hubs/example-hub.json", {
    hub: "example-hub",
    name: "Example Hub",
    variants: [
      { variant: "example-a1-001", cards: ["2:a2-044", "1:a2a-021"] },
    ],
  });

  const decks = loadThumbDecks(dataDir);
  const hubDeck = decks.find((row) => row.name === "hub core cards");

  assert.ok(hubDeck, "hub core cards deck present");
  assert.deepStrictEqual(cardIdsOf(decks, "hub core cards").sort(), ["a2-044", "a2a-021"]);
  const missing = findMissingCardThumbs(dataDir, decks);
  assert.ok(missing.includes("a2a-021-240"), missing.join(","));
});

void test("default loaders read decks from the controlled BUILD_DIR data directory", () => {
  const buildDir = fs.mkdtempSync(path.join(os.tmpdir(), "thumb-build-"));
  writeJson(buildDir, "data/best-decks.json", [
    { name: "fixture-mon-a1-001", lists: [{ cards: ["1:a1-001"] }] },
  ]);
  writeJson(buildDir, "data/best-decks-30d.json", [
    { name: "window-mon-pa-007", lists: [{ cards: ["1:pa-007"] }] },
  ]);

  const thumbsPath = path.join(__dirname, "..", "verify-dist-html", "thumbs");
  const script = `
    const { findMissingCardThumbs, findMissingDeckThumbs } = require(${JSON.stringify(thumbsPath)});
    const dir = process.env.BUILD_DIR;
    process.stdout.write(JSON.stringify({
      cards: findMissingCardThumbs(dir),
      decks: findMissingDeckThumbs(dir),
    }));
  `;
  const result = spawnSync(process.execPath, ["-e", script], {
    encoding: "utf8",
    env: { ...process.env, BUILD_DIR: buildDir },
  });

  assert.strictEqual(result.status, 0, result.stderr);
  const { cards, decks } = JSON.parse(result.stdout);
  assert.deepStrictEqual([...cards].sort(byText), ["a1-001-120", "a1-001-240", "pa-007-120", "pa-007-240"]);
  assert.deepStrictEqual([...decks].sort(byText), ["a1-001-183", "a1-001-96", "pa-007-183", "pa-007-96"]);
});

void test("requires the primary deck file in the configured data directory", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "thumb-data-"));
  assert.throws(() => loadThumbDecks(dataDir), /best-decks\.json/);
});
