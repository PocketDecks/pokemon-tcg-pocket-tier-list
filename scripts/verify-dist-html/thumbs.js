// scripts/verify-dist-html/thumbs.js
// Deck and card thumbnail and deck page image checks.
const fs = require("node:fs");
const path = require("node:path");
const { deckNameToIconIds } = require("../deck-name.mjs");
const { deckSlug } = require("../deck-slug.mjs");
const { CARD_THUMB_WIDTHS, DECK_THUMB_SIZES, DECK_THUMB_VERSION, deckListCardIds } = require("../deck-thumbs.mjs");
const { archiveOnlyHubs } = require("./hubs");
const { DIST_DIR, DATA_DIR, deckDetailEntries, deckPageEntries, loadDecks } = require("./shared");


const loadThumbDecks = (dataDir = DATA_DIR) => {
  const base = loadDecks(dataDir);
  const byName = new Map(base.map((deck) => [deck.name, { name: deck.name, lists: [...(deck.lists ?? [])] }]));
  for (const file of ["best-decks-10d.json", "best-decks-20d.json", "best-decks-30d.json", "best-decks-all.json", "deck-archive.json"]) {
    const filePath = path.join(dataDir, file);
    if (!fs.existsSync(filePath)) continue;
    const rows = JSON.parse(fs.readFileSync(filePath, "utf8"));
    for (const row of rows) {
      const name = row.name;
      if (!name) continue;
      const lists = row.lists ?? [];
      const existing = byName.get(name);
      if (existing) existing.lists.push(...lists);
      else byName.set(name, { name, lists: [...lists] });
    }
  }
  const hubsDir = path.join(dataDir, "hubs");
  if (fs.existsSync(hubsDir)) {
    const hubCardIds = new Set();
    for (const file of fs.readdirSync(hubsDir).filter((name) => name.endsWith(".json"))) {
      const hub = JSON.parse(fs.readFileSync(path.join(hubsDir, file), "utf8"));
      for (const variant of hub.variants ?? []) {
        for (const entry of variant.cards ?? []) {
          const divider = entry.indexOf(":");
          if (divider > 0) hubCardIds.add(entry.slice(divider + 1).toLowerCase());
        }
      }
    }
    byName.set("hub core cards", {
      name: "hub core cards",
      lists: [{ cards: [...hubCardIds].map((id) => `1:${id}`) }],
    });
  }
  return [...byName.values()];
};

const findMissingDeckThumbs = (dir = DIST_DIR, decks = loadThumbDecks()) => {
  const thumbDir = path.join(dir, "thumbs", `v${DECK_THUMB_VERSION}`);
  const ids = new Set();
  for (const deck of decks) {
    for (const id of deckNameToIconIds(deck.name)) ids.add(id);
  }
  return [...ids].flatMap((id) =>
    DECK_THUMB_SIZES.filter(
      (size) => !fs.existsSync(path.join(thumbDir, `${id.toLowerCase()}-${size}.webp`))
    ).map((size) => `${id.toLowerCase()}-${size}`)
  );
};

const findMissingCardThumbs = (dir = DIST_DIR, decks = loadThumbDecks()) => {
  const cardDir = path.join(dir, "thumbs", `v${DECK_THUMB_VERSION}`, "cards");
  return deckListCardIds(decks).flatMap((id) =>
    CARD_THUMB_WIDTHS.filter(
      (width) => !fs.existsSync(path.join(cardDir, `${id}-${width}.webp`))
    ).map((width) => `${id}-${width}`)
  );
};

const collectImagePreloads = (html) =>
  [...html.matchAll(/<link\b[^>]*>/gi)]
    .map((match) => match[0])
    .filter((tag) => /rel=["']preload["']/i.test(tag) && /as=["']image["']/i.test(tag));

const imageCandidates = (tag) =>
  (tag.match(/imagesrcset=["']([^"']*)["']/i)?.[1] ?? "")
    .split(",")
    .map((candidate) => candidate.trim().split(/\s+/)[0])
    .filter(Boolean);

// Preloads without imagesrcset point at one file through href.
const preloadCandidates = (tag) => {
  const srcset = imageCandidates(tag);
  if (srcset.length > 0) return srcset;
  const href = tag.match(/\shref=["']([^"']+)["']/i)?.[1];
  return href ? [href] : [];
};

const deckImagePreloadIssues = (
  dist,
  hubSlugs = new Set(archiveOnlyHubs()),
  cardlessSlugs = new Set()
) =>
  deckDetailEntries(dist)
    .filter((entry) => !hubSlugs.has(path.basename(path.dirname(entry))))
    .flatMap((entry) => {
    const tags = collectImagePreloads(dist.read(entry));
    const expected = cardlessSlugs.has(path.basename(path.dirname(entry))) ? 0 : 1;
    if (tags.length !== expected) {
      return [`${entry}: expected ${expected} image preload${expected === 1 ? "" : "s"}, found ${tags.length}`];
    }
    if (expected === 0) return [];
    const candidates = preloadCandidates(tags[0]);
    if (candidates.length === 0) return [`${entry}: image preload has no href or imagesrcset`];
    return candidates.flatMap((candidate) => {
      const url = candidate.split("?")[0];
      if (!url.startsWith("/thumbs/")) return [`${entry}: ${candidate} is outside /thumbs/`];
      return dist.has(url) ? [] : [`${entry}: ${url} is not built`];
    });
  });

const findMissingLiveDeckPages = (dir = DIST_DIR, decks = loadDecks()) =>
  decks.flatMap((deck) => {
    return deckPageEntries(deckSlug(deck.name))
      .filter((entry) => !fs.existsSync(path.join(dir, entry)))
      .map((entry) => `${entry}: missing`);
  });

module.exports = {
  loadThumbDecks,
  findMissingDeckThumbs,
  findMissingCardThumbs,
  collectImagePreloads,
  imageCandidates,
  deckImagePreloadIssues,
  findMissingLiveDeckPages,
};
