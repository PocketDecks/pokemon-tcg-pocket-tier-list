// Card resolution for Limitless deck-page slugs, used by the deck-name matcher
// and the golden generator.
import cards from "pokemon-tcg-pocket-cards/data/v5/cards.min.json";

import printings from "../data/card-printings.json";
import { canonSet, SET_CODE_PATTERN } from "./set-codes";

export interface IndexedCard {
  name: string;
  set: string;
  number: string;
}

interface CardRecord {
  name: string;
  set_code: string;
  id: string;
}

const norm = (s: string): string => s.toLowerCase().replaceAll(/[^a-z0-9]/g, "");

// A4b and B4b are deluxe reprint sets, so their cards fold onto the earliest
// earlier printing to stop one card spanning several rows.
const REPRINT_SETS = new Set(["A4b", "B4b"]);

const cardIndex = new Map<string, IndexedCard[]>();
const unknownSetCodes = new Set<string>();
for (const card of cards as CardRecord[]) {
  let set: string;
  try {
    set = canonSet(card.set_code);
  } catch {
    unknownSetCodes.add(String(card.set_code));
    continue;
  }
  const number = String(Number(card.id.split("-").pop()));
  const entry: IndexedCard = { name: card.name, set, number };
  const key = norm(card.name);
  const bucket = cardIndex.get(key);
  if (bucket) bucket.push(entry);
  else cardIndex.set(key, [entry]);
}

// Slugs carry set codes; reporting an unrecognised one tells the caller a new
// set reached Limitless and the SET_CODES list needs updating.
export const hasUnknownSetCodes = (): boolean => unknownSetCodes.size > 0;
export const unknownSetCodeList = (): string[] => [...unknownSetCodes].sort();

// Splits a slug into [name, set] pairs. The set code anchors each token so a
// slug like "hydreigon-mega-absol-ex-b1" still yields two cards.
export const slugTokens = (slug: string): [string, string][] => {
  const out: [string, string][] = [];
  let rest = slug;
  const re = new RegExp(`^(?<name>.+?)-(?<set>${SET_CODE_PATTERN})(?:-|$)`, "i");
  while (rest) {
    const m = rest.match(re);
    if (!m) break;
    if (!m.groups) break;
    out.push([m.groups.name, m.groups.set]);
    rest = rest.slice(m[0].length);
  }
  return out;
};

// A slug names the card without its number, and a set can hold several cards
// of one name. The store-derived map says which printing the archetype plays.
const CANONICAL_PRINTINGS = new Map<string, string>();
for (const [set, byName] of Object.entries(
  printings as Record<string, Record<string, string>>
)) {
  for (const [name, number] of Object.entries(byName)) {
    CANONICAL_PRINTINGS.set(
      `${set.toLowerCase()}|${norm(name)}`,
      String(Number(number))
    );
  }
}

const canonicalCard = (card: IndexedCard): IndexedCard => {
  if (!REPRINT_SETS.has(card.set)) return card;
  const hits = cardIndex.get(norm(card.name));
  if (!hits?.length) return card;
  const original = hits
    .filter((c) => !REPRINT_SETS.has(c.set))
    .sort((a, b) => a.set.localeCompare(b.set))[0];
  return original ?? card;
};

// Resolves one name/set token to a card, trying the ex variants that
// Limitless drops from slugs. Pass one prefers a printing in the wanted set
// across every spelling; pass two keeps the first printing in any set.
const resolveCard = (rawName: string, rawSet: string): IndexedCard | null => {
  const wanted = canonSet(rawSet).toLowerCase();
  const candidates = [
    rawName,
    `${rawName}-ex`,
    rawName.replace(/-ex$/, ""),
  ];
  // Pass one: a wanted-set printing across any spelling wins, and the store's
  // printing decides when the set holds more than one card of that name.
  for (const candidate of candidates) {
    const hits = cardIndex.get(norm(candidate));
    if (!hits?.length) continue;
    const exact = hits.find((c) => c.set.toLowerCase() === wanted);
    if (exact) {
      const number = CANONICAL_PRINTINGS.get(
        `${exact.set.toLowerCase()}|${norm(exact.name)}`
      );
      const chosen = number
        ? hits.find(
            (c) => c.set.toLowerCase() === wanted && c.number === number
          )
        : undefined;
      return canonicalCard(chosen ?? exact);
    }
  }
  // Pass two: fall back to the first printing in any set.
  for (const candidate of candidates) {
    const hits = cardIndex.get(norm(candidate));
    if (hits?.length) return canonicalCard(hits[0]);
  }
  return null;
};

// Slugs merge two cards into one token when they share a trailing set code
// (hydreigon-mega-absol-ex-b1), so try each hyphen split.
const resolveToken = (rawName: string, rawSet: string): IndexedCard[] => {
  const direct = resolveCard(rawName, rawSet);
  if (direct) return [direct];

  const parts = rawName.split("-");
  for (let i = 1; i < parts.length; i++) {
    const left = resolveCard(parts.slice(0, i).join("-"), rawSet);
    const right = resolveCard(parts.slice(i).join("-"), rawSet);
    if (left && right && left.name !== right.name) return [left, right];
  }
  return [];
};

// Resolves a whole slug to its cards. Returns empty unless slugTokens
// consumed the entire input and every token resolved to at least one card,
// so a partly matched or partly resolvable slug reads as a failure.
export const resolveSlug = (slug: string): IndexedCard[] => {
  const tokens = slugTokens(slug);
  if (!tokens.length) return [];
  const rejoined = tokens.map(([name, set]) => `${name}-${set}`).join("-");
  if (rejoined !== slug) return [];
  const cards = tokens.map(([name, set]) => resolveToken(name, set));
  if (cards.some((c) => c.length === 0)) return [];
  return cards.flat();
};
