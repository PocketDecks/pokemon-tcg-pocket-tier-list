/** Collection state of a one-card swap: whether the added card is in the
 * visitor's collection, and what the swap sacrifices. Purely informational;
 * it never mutates the collection. */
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

const SwapCollectionTag = ({ addedIds }: Props) => {
  const { t } = useTranslation();
  const { missingCounts } = useMissing();
  const needed = addedIds.reduce((sum, id) => sum + (missingCounts[id] ?? 0), 0);
  return (
    <Tag data-testid="swap-collection-tag" data-owned={needed === 0}>
      {needed === 0
        ? t("deckPage.swapOwned", "added card in your collection")
        : t("deckPage.swapMissing", { count: needed })}
    </Tag>
  );
};

export default SwapCollectionTag;
