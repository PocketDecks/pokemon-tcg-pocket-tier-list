/**
 * A guide card reference links to Limitless; its preview image comes from the
 * installed catalogue, keyed by the id the href encodes.
 */

import { setCode } from "./card-ref";
import { CARDS_BY_ID } from "./cards-api";

const CARD_HREF_PATTERN = /^https:\/\/pocket\.limitlesstcg\.com\/cards\/([A-Za-z0-9-]+)\/(\d+)$/;

/** "https://pocket.limitlesstcg.com/cards/P-A/7" encodes catalogue id "pa-007". */
export const cardIdFromHref = (href: string): string | null => {
  const match = CARD_HREF_PATTERN.exec(href);
  if (!match) return null;
  const set = setCode(match[1].toLowerCase());
  return `${set}-${match[2].padStart(3, "0")}`;
};

/** The exact card image behind a guide card link, or null when the catalogue has no such card. */
export const cardImageFromHref = (href: string): string | null => {
  const id = cardIdFromHref(href);
  if (!id) return null;
  return CARDS_BY_ID.get(id)?.image ?? null;
};
