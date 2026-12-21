// The single set-code enumeration behind the pairing key contract. Both sides
// of the language boundary fold a raw set code into one canonical form, so a
// pairing key is always "Name SET N" with SET one of the closed 28-value list.
// Promo and variant-letter casing collapse here so the scraper and the
// matcher cannot drift apart.

// Set codes in the current standard format, oldest to newest. PA/PB are promo pools, A4b and B4b are reprint sets whose cards fold onto an earlier printing, and SP1 is a special pack whose star cards fold onto C1.
export const STANDARD_SET_CODES = [
  "A1", "A1a", "A2", "A2a", "A2b", "A3", "A3a", "A3b",
  "A4", "A4a", "B1", "B1a", "B2", "B2a", "B2b", "B3",
  "B3a", "B3b", "B4", "B4a", "C1", "C2",
] as const;

const newestStandardSetCode = STANDARD_SET_CODES.at(-1);
if (!newestStandardSetCode) throw new Error("STANDARD_SET_CODES is empty");

// The last standard set, which is the current format.
export const NEWEST_STANDARD_SET_CODE = newestStandardSetCode;

// Set codes outside the standard format (promo pools, the A4b and B4b reprints, and the SP1 special pack).
export const NON_STANDARD_SET_CODES = ["PA", "PB", "P-C", "A4b", "B4b", "SP1"] as const;

// Every set code, standard and non-standard.
export const SET_CODES: readonly string[] = [
  ...STANDARD_SET_CODES,
  ...NON_STANDARD_SET_CODES,
];

// Raw spelling -> canonical. Limitless writes promos as p-a / p-b in slugs
// and pa / pb in card data, and varies variant-letter casing freely, so every
// spelling that reaches us folds to one form here.
const CANONICAL = new Map<string, string>();
for (const code of SET_CODES) {
  CANONICAL.set(code.toLowerCase(), code);
}
CANONICAL.set("p-a", "PA");
CANONICAL.set("p-b", "PB");
CANONICAL.set("p-c", "P-C");
CANONICAL.set("pc", "P-C");

// Regex alternation of every set code, longest-first so a1a beats a1; generated rather than hand-ordered.
export const SET_CODE_PATTERN = [...CANONICAL.keys()]
  .sort((a, b) => b.length - a.length || a.localeCompare(b))
  .join("|");

// Folds a raw set code to its canonical form, throwing on anything the closed list does not recognise.
export const canonSet = (raw: string): string => {
  const canonical = CANONICAL.get(String(raw).trim().toLowerCase());
  if (!canonical) throw new Error(`unknown set code: ${JSON.stringify(raw)}`);
  return canonical;
};

// Builds the canonical pairing key "Name SET N" from a card's name, set, and number.
export const cardKey = (name: string, set: string, number: string): string =>
  `${name} ${canonSet(set)} ${number}`;
