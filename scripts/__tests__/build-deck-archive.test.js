const deck = (percentOfGames) => ({ name: "Alpha-B1-001", lists: [{ cards: ["2:b1-001"] }], percentOfGames });
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  applyLive,
  applyRoutineEras,
  closedEraMismatches,
  deckShare,
  eraBoundaries,
  eraHashes,
  eraPublishDates,
  hubFileIssues,
  hubFileText,
  hubFilesFromState,
  listCardIds,
  missingStoredEras,
  replaceEraSightings,
  routineEraId,
  variantErasFromSnapshots,
  variantStateFromHubs,
  variantStateFromSnapshots,
} = require("../build-deck-archive.mjs");

const legacyCard = (count, set, number, name) => ({ count, set, number, name });

void test("a current list yields its count and card id strings unchanged", () => {
  const deck = {
    name: "mega-altaria-ex-b1-102",
    lists: [{ cards: ["2:b1-102", "1:b1-225"], score: 0.4, strength: 0.5 }],
  };
  assert.deepEqual(listCardIds(deck), ["2:b1-102", "1:b1-225"]);
});

void test("a deck with object cards yields count and lower-case set-number ids", () => {
  const deck = {
    name: "Togekiss-A2-065",
    cards: [legacyCard(2, "A2", "65", "Togekiss"), legacyCard(2, "P-A", "7", "Professor's Research")],
  };
  assert.deepEqual(listCardIds(deck), ["2:a2-065", "2:pa-007"]);
});

void test("a list that cannot be parsed yields no cards", () => {
  assert.deepEqual(listCardIds({ name: "x", lists: [{ cards: ["two:b1-102"] }] }), []);
  assert.deepEqual(listCardIds({ name: "x", cards: [{ count: 2, set: "A2" }] }), []);
  assert.deepEqual(listCardIds({ name: "x", percentOfGames: 0.1 }), []);
});

void test("share is the percent of games, falling back to popularity", () => {
  assert.equal(deckShare({ percentOfGames: 0.2, popularity: 0.5 }), 0.2);
  assert.equal(deckShare({ popularity: 0.3 }), 0.3);
  assert.equal(deckShare({}), null);
});

void test("snapshots keep the newest cards and the highest share with the date it was seen", () => {
  const state = variantStateFromSnapshots([
    {
      date: "2026-03-01",
      decks: [{ name: "mega-altaria-ex-b1-102", lists: [{ cards: ["2:b1-102"] }], percentOfGames: 0.1 }],
    },
    {
      date: "2026-02-01",
      decks: [
        { name: "mega-altaria-ex-b1-102", lists: [{ cards: ["1:b1-102"] }], percentOfGames: 0.3 },
        { name: "Greninja-B1-073", cards: [legacyCard(2, "B1", "73", "Greninja")], percentOfGames: 0.2 },
      ],
    },
    {
      date: "2026-01-01",
      decks: [{ name: "Greninja-B1-073", cards: [legacyCard(1, "B1", "73", "Greninja")], percentOfGames: 0.4 }],
    },
  ]);
  assert.deepEqual(state.get("mega-altaria-ex-b1-102"), {
    cards: ["2:b1-102"],
    peakShare: 0.3,
    peakDate: "2026-02-01",
  });
  assert.deepEqual(state.get("greninja-b1-073"), {
    cards: ["2:b1-073"],
    peakShare: 0.4,
    peakDate: "2026-01-01",
  });
});

void test("an unparseable newest list leaves the cards empty rather than falling back", () => {
  const state = variantStateFromSnapshots([
    { date: "2026-03-01", decks: [{ name: "Vileplume-A1-001", lists: [{ cards: ["bad"] }], percentOfGames: 0.1 }] },
    { date: "2026-02-01", decks: [{ name: "Vileplume-A1-001", lists: [{ cards: ["2:a1-001"] }], percentOfGames: 0.1 }] },
  ]);
  assert.deepEqual(state.get("vileplume-a1-001").cards, []);
});

void test("live decks refresh their cards and raise the peak only when the current share is higher", () => {
  const state = new Map([
    ["mega-altaria-ex-b1-102", { cards: ["2:b1-102"], peakShare: 0.3, peakDate: "2026-02-01" }],
  ]);
  applyLive(state, [{ name: "mega-altaria-ex-b1-102", lists: [{ cards: ["1:b1-102"] }], percentOfGames: 0.2 }], "2026-11-02");
  assert.deepEqual(state.get("mega-altaria-ex-b1-102"), {
    cards: ["1:b1-102"],
    peakShare: 0.3,
    peakDate: "2026-02-01",
  });
  applyLive(state, [{ name: "mega-altaria-ex-b1-102", lists: [{ cards: ["1:b1-102"] }], percentOfGames: 0.5 }], "2026-11-02");
  assert.deepEqual(state.get("mega-altaria-ex-b1-102"), {
    cards: ["1:b1-102"],
    peakShare: 0.5,
    peakDate: "2026-11-02",
  });
});

const archive = [
  {
    variant: "mega-altaria-ex-b1-102",
    hub: "mega-altaria-ex",
    name: "mega-altaria-ex-b1-102",
    firstSeen: "2025-10-31",
    lastSeen: "2026-11-02",
  },
  {
    variant: "mega-altaria-ex-b1-102&espeon-b3a-020",
    hub: "mega-altaria-ex",
    name: "Mega Altaria ex-B1-102&Espeon-B3a-020",
    firstSeen: "2025-12-01",
    lastSeen: "2026-01-15",
  },
];

const state = new Map([
  ["mega-altaria-ex-b1-102", { cards: ["2:b1-102", "1:b1-225"], peakShare: 0.3, peakDate: "2026-02-01" }],
  ["mega-altaria-ex-b1-102&espeon-b3a-020", { cards: [], peakShare: null, peakDate: null }],
]);

void test("hub files list every variant with its name, dates, peak and cards", () => {
  const hub = hubFilesFromState(archive, state).get("mega-altaria-ex");
  assert.equal(hub.hub, "mega-altaria-ex");
  assert.equal(hub.name, "Mega Altaria ex");
  assert.deepEqual(hub.variants[0], {
    variant: "mega-altaria-ex-b1-102",
    name: "mega-altaria-ex-b1-102",
    firstSeen: "2025-10-31",
    lastSeen: "2026-11-02",
    peakShare: 0.3,
    peakDate: "2026-02-01",
    cards: ["2:b1-102", "1:b1-225"],
  });
  assert.equal(hub.variants[1].peakShare, null);
  assert.deepEqual(hub.variants[1].cards, []);
});

void test("state read back from hub files matches the state that wrote them", () => {
  const restored = variantStateFromHubs([...hubFilesFromState(archive, state).values()]);
  for (const [variant, expected] of state) {
    assert.deepEqual(restored.get(variant), { ...expected, eras: [] }, variant);
  }
});

void test("hub file checks report missing, stale and orphan files", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hub-files-"));
  const expected = new Map([
    ["a", { hub: "a", name: "A", variants: [] }],
    ["b", { hub: "b", name: "B", variants: [] }],
    ["c", { hub: "c", name: "C", variants: [] }],
  ]);
  fs.writeFileSync(path.join(dir, "a.json"), hubFileText(expected.get("a")));
  fs.writeFileSync(path.join(dir, "b.json"), hubFileText({ hub: "b", name: "B", variants: [{}] }));
  fs.writeFileSync(path.join(dir, "z.json"), hubFileText({ hub: "z", name: "Z", variants: [] }));
  assert.deepEqual(hubFileIssues(expected, dir), [
    "b.json is stale",
    "c.json is missing",
    "z.json is an orphan",
  ]);
});

void test("a peak measured outside the sighting range is ignored", () => {
  const ranges = new Map([["alpha-b1-001", { firstSeen: "2026-10-30", lastSeen: "2026-11-02" }]]);
  const state = variantStateFromSnapshots(
    [
      { date: "2026-11-02", decks: [deck(0.05)] },
      { date: "2026-10-01", decks: [deck(0.9)] },
      { date: "2026-10-31", decks: [deck(0.08)] },
    ],
    ranges
  );
  assert.deepEqual(state.get("alpha-b1-001"), { cards: ["2:b1-001"], peakShare: 0.08, peakDate: "2026-10-31" });
});

void test("every committed hub file keeps each peak date inside its variant's sighting range", () => {
  const dir = path.join(__dirname, "..", "..", "public", "data", "hubs");
  const offenders = [];
  for (const name of fs.readdirSync(dir)) {
    const hub = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
    for (const variant of hub.variants) {
      if (variant.peakDate === null) continue;
      if (variant.peakDate < variant.firstSeen || variant.peakDate > variant.lastSeen) offenders.push(variant.variant);
    }
  }
  assert.deepEqual(offenders, []);
});

void test("the core list is the highest-scoring list, not the first", () => {
  const deck = {
    name: "Alpha-B1-001",
    lists: [
      { cards: ["1:a1-001"], score: 0.2 },
      { cards: ["2:b1-002"], score: 0.9 },
    ],
  };
  assert.deepEqual(listCardIds(deck), ["2:b1-002"]);
});

void test("lists without scores keep the first list with cards", () => {
  const deck = {
    name: "Alpha-B1-001",
    lists: [{ cards: [] }, { cards: ["1:a1-001"] }, { cards: ["2:b1-002"] }],
  };
  assert.deepEqual(listCardIds(deck), ["1:a1-001"]);
});

void test("era boundaries skip Deluxe packs and chain end dates", () => {
  const eras = eraBoundaries([
    { id: "a4b", release_date: "2025-09-30" },
    { id: "c1", release_date: "2026-10-29" },
    { id: "b1", release_date: "2025-10-30" },
  ]);
  assert.deepEqual(eras, [
    { id: "b1", start: "2025-10-30", end: "2026-10-29" },
    { id: "c1", start: "2026-10-29", end: null },
  ]);
});

void test("era boundaries skip special packs sharing a release date", () => {
  const eras = eraBoundaries([
    { id: "sp1", release_date: "2026-10-29" },
    { id: "c1", release_date: "2026-10-29" },
  ]);
  assert.deepEqual(eras, [{ id: "c1", start: "2026-10-29", end: null }]);
});

void test("era boundaries skip promo sets sharing the published field", () => {
  const eras = eraBoundaries([
    { id: "pb", release_date: "2025-10-30" },
    { id: "c1", release_date: "2026-10-29" },
    { id: "pc", release_date: "2026-11-01" },
  ]);
  assert.deepEqual(eras, [{ id: "c1", start: "2026-10-29", end: null }]);
});

void test("one publish per era keeps the last deck file inside the era", () => {
  const eras = [
    { id: "b4a", start: "2026-08-27", end: "2026-10-29" },
    { id: "c1", start: "2026-10-29", end: null },
  ];
  const picks = eraPublishDates(
    [{ date: "2026-10-27" }, { date: "2026-09-01" }, { date: "2026-12-11" }, { date: "2026-08-01" }],
    eras
  );
  assert.equal(picks.get("b4a"), "2026-10-27");
  assert.equal(picks.get("c1"), "2026-12-11");
  const sightings = variantErasFromSnapshots(
    [
      { date: "2026-10-27", decks: [{ name: "Alpha-B1-001" }, { name: "Alpha-B1-001" }] },
      { date: "2026-12-11", decks: [{ name: "Alpha-B1-001" }] },
    ],
    eras,
    [{ name: "Alpha-B1-001" }],
    "2026-12-12"
  );
  assert.deepEqual(sightings.get("alpha-b1-001"), [
    { era: "b4a", date: "2026-10-27" },
    { era: "c1", date: "2026-12-12" },
  ]);
});

void test("routine era selection rejects an era whose stored markers are missing", () => {
  const eras = [
    { id: "b4a", start: "2026-08-27", end: "2026-10-29" },
    { id: "c1", start: "2026-10-29", end: null },
  ];
  const archive = [{ variant: "alpha-b1-001", lastSeen: "2026-10-27" }];
  const state = new Map([
    ["alpha-b1-001", { eras: [{ era: "b4a", date: "2026-10-27" }] }],
  ]);
  assert.deepEqual(missingStoredEras(state, archive, eras), []);
  assert.equal(routineEraId(state, eras, "2026-12-11", archive), "c1");
  const stripped = new Map([["alpha-b1-001", { eras: [] }]]);
  assert.deepEqual(missingStoredEras(stripped, archive, eras), ["b4a"]);
  assert.throws(
    () => routineEraId(stripped, eras, "2026-12-11", archive),
    /missing era b4a/
  );
});

void test("routine era selection without expansion data rejects a missing latest publication", () => {
  const archive = [{ variant: "alpha-b1-001", lastSeen: "2026-12-11" }];
  const healthy = new Map([
    ["alpha-b1-001", { eras: [{ era: "c1", date: "2026-12-11" }] }],
  ]);
  assert.equal(routineEraId(healthy, [], "2026-12-12", archive), "c1");
  const stripped = new Map([
    ["alpha-b1-001", { eras: [{ era: "b4a", date: "2026-10-27" }] }],
  ]);
  assert.throws(
    () => routineEraId(stripped, [], "2026-12-11", archive),
    /missing era for 2026-12-11/
  );
});

void test("full era rebuild clears memberships absent from every retained publication", () => {
  const state = new Map([
    ["alpha-b1-001", { eras: [{ era: "c1", date: "2026-12-11" }] }],
    ["ghost-b1-002", { eras: [{ era: "c1", date: "2026-12-11" }] }],
  ]);
  replaceEraSightings(
    state,
    new Map([["alpha-b1-001", [{ era: "c1", date: "2026-12-13" }]]])
  );
  assert.deepEqual(state.get("alpha-b1-001").eras, [{ era: "c1", date: "2026-12-13" }]);
  assert.deepEqual(state.get("ghost-b1-002").eras, []);

  const archive = [...state.keys()].map((variant) => ({
    variant,
    hub: "alpha",
    name: variant,
    firstSeen: "2026-12-11",
    lastSeen: "2026-12-13",
  }));
  const hub = hubFilesFromState(archive, state).get("alpha");
  assert.equal(hub.variants.find((entry) => entry.variant === "ghost-b1-002").eras, undefined);
  assert.deepEqual(Object.keys(eraHashes(state)), ["c1"]);
});

void test("routine era update replaces current membership and retains closed eras", () => {
  const state = new Map([
    ["alpha-b1-001", { eras: [{ era: "b4a", date: "2026-10-27" }, { era: "c1", date: "2026-12-11" }] }],
    ["removed-b1-002", { eras: [{ era: "b4a", date: "2026-10-27" }, { era: "c1", date: "2026-12-11" }] }],
    ["beta-b1-003", { eras: [{ era: "b4a", date: "2026-10-27" }] }],
  ]);
  applyRoutineEras(
    state,
    [{ name: "Alpha-B1-001" }, { name: "Beta-B1-003" }],
    "c1",
    "2026-12-12"
  );
  assert.deepEqual(state.get("alpha-b1-001").eras, [
    { era: "b4a", date: "2026-10-27" },
    { era: "c1", date: "2026-12-12" },
  ]);
  assert.deepEqual(state.get("removed-b1-002").eras, [{ era: "b4a", date: "2026-10-27" }]);
  assert.deepEqual(state.get("beta-b1-003").eras, [
    { era: "b4a", date: "2026-10-27" },
    { era: "c1", date: "2026-12-12" },
  ]);
});

void test("closed era membership hashes catch a removed or added marker but ignore the current era", () => {
  const state = new Map([
    ["alpha-b1-001", { eras: [{ era: "b4a", date: "2026-10-27" }, { era: "c1", date: "2026-12-11" }] }],
    ["beta-b1-003", { eras: [{ era: "b4a", date: "2026-10-27" }] }],
  ]);
  const manifest = eraHashes(state);
  assert.deepEqual(closedEraMismatches(state, "c1", manifest), []);

  const missing = new Map([
    ["alpha-b1-001", { eras: [{ era: "c1", date: "2026-12-11" }] }],
    ["beta-b1-003", { eras: [{ era: "b4a", date: "2026-10-27" }] }],
  ]);
  assert.deepEqual(closedEraMismatches(missing, "c1", manifest), ["b4a"]);

  const extra = new Map([
    ["alpha-b1-001", { eras: [{ era: "b4a", date: "2026-10-27" }, { era: "c1", date: "2026-12-11" }] }],
    ["beta-b1-003", { eras: [{ era: "b4a", date: "2026-10-27" }] }],
    ["gamma-b1-004", { eras: [{ era: "b4a", date: "2026-10-27" }] }],
  ]);
  assert.deepEqual(closedEraMismatches(extra, "c1", manifest), ["b4a"]);

  const currentChanged = new Map([
    ["alpha-b1-001", { eras: [{ era: "b4a", date: "2026-10-27" }, { era: "c1", date: "2026-12-12" }] }],
    ["beta-b1-003", { eras: [{ era: "b4a", date: "2026-10-27" }] }],
  ]);
  assert.deepEqual(closedEraMismatches(currentChanged, "c1", manifest), []);
});
