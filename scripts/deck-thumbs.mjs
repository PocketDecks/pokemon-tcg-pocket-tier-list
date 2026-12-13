import fs from "node:fs";
import path from "node:path";

export const ART_SIZE = { width: 367, height: 512 };

const TILE_ART_SCALE = 2.8;
const TILE_ART_TOP = -0.32;

export const deriveCropRect = (art = ART_SIZE, scale = TILE_ART_SCALE, top = TILE_ART_TOP) => {
  const artWidth = scale * (art.width / art.height);
  const left = (1 - artWidth) / 2;
  return {
    left: Math.round((-left / artWidth) * art.width),
    top: Math.round((-top / scale) * art.height),
    width: Math.round((1 / artWidth) * art.width),
    height: Math.round((1 / scale) * art.height),
  };
};

export const DECK_THUMB_CROP = deriveCropRect();

export const DECK_THUMB_QUALITY = 80;

export const DECK_THUMB_VERSION = "3";
export const DECK_THUMB_SIZES = [96, 183];

export const deckThumbUrl = (cardId, size = 183) =>
  `/thumbs/v${DECK_THUMB_VERSION}/${cardId}-${size}.webp?v=${DECK_THUMB_VERSION}`;

const CARD_IMAGE = /([a-z0-9]+)\/(\d+)\.webp$/;

export const cardIdFromImage = (image) => {
  const match = image.match(CARD_IMAGE);
  return match ? `${match[1]}-${match[2]}` : null;
};

export const CARD_THUMB_WIDTHS = [120, 240];
export const CARD_THUMB_ASPECT = { width: 367, height: 512 };

export const cardThumbHeight = (width) =>
  Math.round((width * CARD_THUMB_ASPECT.height) / CARD_THUMB_ASPECT.width);

export const cardThumbUrl = (cardId, width) =>
  `/thumbs/v${DECK_THUMB_VERSION}/cards/${cardId}-${width}.webp?v=${DECK_THUMB_VERSION}`;

export const cardThumbSrcSet = (cardId) =>
  CARD_THUMB_WIDTHS.map((width) => `${cardThumbUrl(cardId, width)} ${width}w`).join(", ");

export const DECK_CARD_SIZES = "(max-width: 900px) calc(50vw - 36px), 240px";

const deckListCardId = (ref) => ref.split(":")[1];

export const deckListCardIds = (decks) => {
  const ids = new Set();
  for (const deck of decks) {
    for (const list of deck.lists ?? []) {
      for (const ref of list.cards) ids.add(deckListCardId(ref));
    }
  }
  return [...ids];
};

export const firstBestListCardId = (deck) => {
  const lists = deck.lists?.filter((list) => list.cards.length > 0) ?? [];
  if (!lists.length) return null;
  const best = lists.reduce((top, list) => (list.score > top.score ? list : top));
  return deckListCardId(best.cards[0]);
};

const WINDOW_FILES = ["best-decks-10d.json", "best-decks-20d.json", "best-decks-30d.json", "best-decks-all.json", "deck-archive.json"];

export const loadThumbDecks = (dataDir) => {
  const primaryPath = path.join(dataDir, "best-decks.json");
  let primary;
  try {
    primary = JSON.parse(fs.readFileSync(primaryPath, "utf8"));
  } catch (error) {
    throw new Error(`Unable to load deck data from ${primaryPath}: ${error.message}`, { cause: error });
  }
  const byName = new Map(primary.map((deck) => [deck.name, { name: deck.name, lists: [...(deck.lists ?? [])] }]));
  for (const file of WINDOW_FILES) {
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
