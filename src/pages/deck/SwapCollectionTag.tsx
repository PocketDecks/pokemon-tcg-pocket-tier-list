/** Collection state of a one-card swap: whether the added card's required
 * copies are affordable given the marks, and what the swap sacrifices. Purely
 * informational; it never mutates the collection. Affordability follows the
 * same required/available model as isAffordable: each card exists in at most
 * two copies, and a mark consumes one available copy. */
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import useMissing from "../../app/use-missing";

interface Props {
  addedIds: readonly string[];
}

const Tag = styled.span`
  margin-left: 0.8rem;
  font-size: 1.2rem;
  color: var(--text-muted);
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
  return (
    <Tag data-testid="swap-collection-tag" data-owned={shortfall === 0}>
      {shortfall === 0
        ? t("deckPage.swapOwned")
        : t("deckPage.swapMissing", { count: shortfall })}
    </Tag>
  );
};

export default SwapCollectionTag;
