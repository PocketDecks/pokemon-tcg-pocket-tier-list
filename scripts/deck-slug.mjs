export const deckSlug = (name) =>
  name
    .replaceAll('♀', "-f")
    .replaceAll('♂', "-m")
    .normalize("NFKD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9&\s-]/g, "")
    .replaceAll(/\s/g, "-")
    .replaceAll(/-+/g, "-");
