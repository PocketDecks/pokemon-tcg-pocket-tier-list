export const DELUXE_EXPANSION_IDS = new Set(["a4b", "b4b"]);

// SP1 (First Partners) is a special pack released on the same day as C1. It
// is not listed as its own expansion and never counts as the newest set.
export const SPECIAL_PACK_EXPANSION_IDS = new Set(["sp1"]);

export const isListedExpansion = (expansion) =>
  !DELUXE_EXPANSION_IDS.has(expansion.id) && !SPECIAL_PACK_EXPANSION_IDS.has(expansion.id);

export const newestExpansion = (list) =>
  list
    .filter((expansion) => isListedExpansion(expansion) && expansion.release_date)
    .reduce(
      (newest, expansion) =>
        !newest ||
        expansion.release_date > newest.release_date ||
        (expansion.release_date === newest.release_date && expansion.id > newest.id)
          ? expansion
          : newest,
      null
    );

export const expansionCode = (id) =>
  /^p[a-z]$/.test(id) ? id.toUpperCase() : id.charAt(0).toUpperCase() + id.slice(1);
