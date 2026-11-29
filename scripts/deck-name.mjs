export const deckNameToIconIds = (name) =>
  name.split("&").flatMap((cardName) => {
    const cardNameParts = cardName.split("-");
    if (cardNameParts.length < 3) return [];
    const set = cardNameParts.at(-3) === "p"
      ? `p${cardNameParts.at(-2)}`
      : cardNameParts.at(-2);
    return [`${set}-${cardNameParts.at(-1)}`];
  });
