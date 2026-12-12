import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { isMainModule } from "./is-main-module.mjs";
import sharp from "sharp";
import { deckNameToIconIds } from "./deck-name.mjs";
import {
  CARD_THUMB_WIDTHS,
  DECK_THUMB_CROP,
  DECK_THUMB_QUALITY,
  DECK_THUMB_SIZES,
  DECK_THUMB_VERSION,
  cardThumbHeight,
  deckListCardIds,
} from "./deck-thumbs.mjs";

const ATTEMPTS = 3;
const CARD_DIR = "cards";

const CROP_VARIANTS = DECK_THUMB_SIZES.map((size) => ({ width: size, height: size }));
const CARD_VARIANTS = CARD_THUMB_WIDTHS.map((width) => ({ width, height: cardThumbHeight(width) }));

const fetchBuffer = async (url) => {
  let lastError;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`);
      }
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`${url}: ${lastError?.message ?? "unknown error"}`);
};

export const thumbCardIds = (decks) => {
  const ids = new Set();
  for (const deck of decks) {
    for (const id of deckNameToIconIds(deck.name)) ids.add(id);
  }
  return [...ids];
};

export const cropArt = (buffer, size) =>
  sharp(buffer)
    .extract(DECK_THUMB_CROP)
    .resize(size, size)
    .webp({ quality: DECK_THUMB_QUALITY })
    .toBuffer();

export const cardArt = (buffer, width) =>
  sharp(buffer)
    .resize(width, cardThumbHeight(width), { fit: "fill" })
    .webp({ quality: DECK_THUMB_QUALITY })
    .toBuffer();

const isValidThumbnail = async (filePath, width, height) => {
  if (!fs.existsSync(filePath)) return false;
  try {
    const buffer = fs.readFileSync(filePath);
    const metadata = await sharp(buffer).metadata();
    if (metadata.format !== "webp" || metadata.width !== width || metadata.height !== height) {
      return false;
    }
    await sharp(buffer).raw().toBuffer();
    return true;
  } catch {
    return false;
  }
};

const findMissingVariantIds = async (ids, dir, variants) => {
  const missing = [];
  for (const id of ids) {
    const valid = await Promise.all(
      variants.map(({ width, height }) => isValidThumbnail(path.join(dir, `${id.toLowerCase()}-${width}.webp`), width, height))
    );
    if (valid.some((value) => !value)) missing.push(id);
  }
  return missing;
};

export const findMissingThumbnailIds = (ids, outDir) =>
  findMissingVariantIds(ids, outDir, CROP_VARIANTS);

export const findMissingCardThumbnailIds = (ids, outDir) =>
  findMissingVariantIds(ids, path.join(outDir, CARD_DIR), CARD_VARIANTS);

export const writeThumbnail = (outDir, id, size, buffer) => {
  const destination = path.join(outDir, `${id.toLowerCase()}-${size}.webp`);
  const temporary = `${destination}.${process.pid}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temporary, buffer);
    fs.renameSync(temporary, destination);
  } catch (error) {
    fs.rmSync(temporary, { force: true });
    throw error;
  }
};

const runWithConcurrency = async (items, worker, concurrency) => {
  const results = [];
  let nextIndex = 0;
  const run = async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await worker(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
  return results;
};

export const generateThumbnails = async ({ decks, imageById, outDir }) => {
  const cardDir = path.join(outDir, CARD_DIR);
  fs.mkdirSync(cardDir, { recursive: true });
  const cropIds = await findMissingThumbnailIds(thumbCardIds(decks), outDir);
  const cardIds = await findMissingCardThumbnailIds(deckListCardIds(decks), outDir);
  const cropSet = new Set(cropIds);
  const cardSet = new Set(cardIds);
  const ids = [...new Set([...cropIds, ...cardIds])];
  const generated = await runWithConcurrency(
    ids,
    async (id) => {
      const image = imageById.get(id.toLowerCase());
      if (!image) throw new Error(`no card record for ${id}`);
      const source = Buffer.isBuffer(image) ? image : await fetchBuffer(image);
      const jobs = [];
      if (cropSet.has(id)) {
        for (const size of DECK_THUMB_SIZES) {
          jobs.push(cropArt(source, size).then((thumb) => writeThumbnail(outDir, id, size, thumb)));
        }
      }
      if (cardSet.has(id)) {
        for (const width of CARD_THUMB_WIDTHS) {
          jobs.push(cardArt(source, width).then((thumb) => writeThumbnail(cardDir, id, width, thumb)));
        }
      }
      await Promise.all(jobs);
      return id;
    },
    8
  );
  return generated;
};

const main = async () => {
  const cwd = process.cwd();
  const primaryPath = path.join(cwd, "public", "data", "best-decks.json");
  const decks = JSON.parse(fs.readFileSync(primaryPath, "utf8"));
  for (const file of ["best-decks-10d.json", "best-decks-20d.json", "best-decks-30d.json", "best-decks-all.json"]) {
    const filePath = path.join(cwd, "public", "data", file);
    if (fs.existsSync(filePath)) decks.push(...JSON.parse(fs.readFileSync(filePath, "utf8")));
  }
  const archivePath = path.join(cwd, "public", "data", "deck-archive.json");
  if (fs.existsSync(archivePath)) {
    for (const entry of JSON.parse(fs.readFileSync(archivePath, "utf8"))) {
      decks.push({ name: entry.name, lists: [{ cards: [] }] });
    }
  }
  const hubsDir = path.join(cwd, "public", "data", "hubs");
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
    decks.push({
      name: "hub core cards",
      lists: [{ cards: [...hubCardIds].map((id) => `1:${id}`) }],
    });
  }
  const cards = JSON.parse(
    fs.readFileSync(
      path.join(cwd, "node_modules", "pokemon-tcg-pocket-cards", "data", "v5", "cards.core.min.json"),
      "utf8"
    )
  );
  const imageById = new Map(cards.map((card) => [card.id.toLowerCase(), card.image]));
  const outDir = path.join(cwd, "public", "thumbs", `v${DECK_THUMB_VERSION}`);
  const generated = await generateThumbnails({ decks, imageById, outDir });
  console.log(`generate-deck-thumbs: wrote ${generated.length} thumbnail sets to ${outDir}`);
};

if (isMainModule(import.meta.url)) {
  main().catch((error) => {
    console.error(`generate-deck-thumbs: ${error.message}`);
    process.exit(1);
  });
}
