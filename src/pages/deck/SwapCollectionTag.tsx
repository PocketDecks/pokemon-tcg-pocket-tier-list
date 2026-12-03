/** Collection state of a one-card swap: only missing/insufficient-copy
 * warnings are shown. A card with no marks stays unlabelled — no marks is not
 * a positive ownership claim. Purely informational; it never mutates the
 * collection. Affordability follows the same required/available model as
 * isAffordable: each card exists in at most two copies, and a mark consumes
 * one available copy. */
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import useMissing from "../../app/use-missing";

interface Props {
  addedIds: readonly string[];
}

const Tag = styled.span`
  margin-left: 0.8rem;
  font-size: 1.2rem;
  color: var(--status-down);
`;

/** One card's affordability: the candidate requires the given copy count and
 * the marks leave 2 - marks available. One remaining copy satisfies one
 * required copy. */
export const addedCardAffordable = (
  required: number,
  marks: number
): boolean => 2 - marks >= required;

const SwapCollectionTag = ({ addedIds }: Props) => {
  const { t } = useTranslation();
  const { missingCounts } = useMissing();
  const required = new Map<string, number>();
  for (const id of addedIds) required.set(id, (required.get(id) ?? 0) + 1);
  let shortfall = 0;
  for (const [id, needed] of required) {
    const available = 2 - (missingCounts[id] ?? 0);
    if (available < needed) shortfall += needed - available;
  }
  if (shortfall === 0) return null;
  return (
    <Tag data-testid="swap-collection-tag">
      {t("deckPage.swapMissing", { count: shortfall })}
    </Tag>
  );
};

export default SwapCollectionTag;
