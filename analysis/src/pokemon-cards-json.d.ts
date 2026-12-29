declare module "pokemon-tcg-pocket-cards/data/v5/cards.min.json" {
  interface CardRecord {
    id: string;
    name: string;
    set_code: string;
    evolves_from: string | null;
    ex: boolean;
    image: string;
  }

  const cards: CardRecord[];
  export default cards;
}
