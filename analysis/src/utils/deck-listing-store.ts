// The per-set Limitless deck listing store. Each set page is one snapshot of
// its own decks array; fetching a set REPLACES that array, so no data is lost
// by folding, and the matcher reads listings directly instead of inferring a
// primary/secondary graph.
//
// DeckListing and SetListing are declared only here. They describe the on-disk
// shape of limitless-decks.json, and a copy kept anywhere else has drifted out
// of step before: a hand-maintained duplicate of a pipeline shape once fell
// behind the source, and a later change had to fix the schema as a result.
// Import these from this file rather than redeclaring them.
import { STANDARD_SET_CODES } from "./set-codes";
import { isJsonObject } from "../../../src/app/json";

// One row from a Limitless set page, exactly as the page shows it.
export interface DeckListing {
  name: string;
  slug: string;
  count: number;
}

// One set's snapshot.
export interface SetListing {
  decks: DeckListing[];
}

// The store: last update time, the newest standard set that was actually
// fetched, and every set's current snapshot.
export interface DeckListingStore {
  updatedAt: string | null;
  currentSet: string | null;
  sets: Record<string, SetListing>;
}

// Scrape order: standard sets oldest to newest. Only these have a Limitless
// tournament page, so only these are ever fetched.
//
// PA, PB, A4b and B4b have no deck page of their own. Scraping them fetched
// whatever a missing page returns and filed it under three set keys, so one
// body was committed as four separate snapshots and the promo pools carried
// hundreds of archetype rows that belong to no promo set. A snapshot is only
// meaningful for a set Limitless actually lists.
export const SETS_SCRAPE_ORDER: readonly string[] = [...STANDARD_SET_CODES];

const emptyStore = (): DeckListingStore => ({
  updatedAt: null,
  currentSet: null,
  sets: {},
});

const isDeckListing = (value: unknown): value is DeckListing =>
  isJsonObject(value) &&
  typeof value.name === "string" &&
  typeof value.slug === "string" &&
  typeof value.count === "number";

const isSetListing = (value: unknown): value is SetListing =>
  isJsonObject(value) && Array.isArray(value.decks) && value.decks.every(isDeckListing);

// Reads the store from disk, or a fresh empty store when none exists.
export const readStore = (raw: string | null): DeckListingStore => {
  if (!raw) return emptyStore();
  const parsed: unknown = JSON.parse(raw);
  if (!isJsonObject(parsed)) return emptyStore();
  const sets: Record<string, SetListing> = {};
  if (isJsonObject(parsed.sets)) {
    for (const [key, listing] of Object.entries(parsed.sets)) {
      if (isSetListing(listing)) sets[key] = listing;
    }
  }
  return {
    updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
    currentSet: typeof parsed.currentSet === "string" ? parsed.currentSet : null,
    sets,
  };
};

// Replaces one set's decks array with the freshly scraped page. Other sets are
// untouched, so a retry that only fetches some pages cannot blank the rest.
export const mergeSetPage = (
  store: DeckListingStore,
  set: string,
  decks: DeckListing[]
): void => {
  store.sets[set] = { decks };
};

// Fingerprints one page's rows so two sets that come back identical can be
// spotted. A set page is unique to its set, so the same fingerprint twice in
// one run means one body was served for several sets.
export const pageFingerprint = (decks: readonly DeckListing[]): string =>
  JSON.stringify(decks);

// Chooses the current set: only adopt a newly fetched set if we actually saw
// it, so a single timeout cannot regress currentSet and rename decks.
export const pickCurrentSet = (
  current: string | null,
  newest: string,
  fetchedSets: ReadonlySet<string>
): string | null => (fetchedSets.has(newest) ? newest : current);

// Serialises the set snapshots to a string for change detection.
export const snapshot = (store: DeckListingStore): string =>
  JSON.stringify(store.sets);
