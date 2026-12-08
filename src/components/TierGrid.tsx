import styled from "styled-components";
import { buildTiers, TIER_COUNT } from "../app/tier-helper";
import React from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from "react-i18next";

const Page = styled.div`
  width: 100%;
  height: calc(100dvh - var(--ad-anchor-h, 0px));
  display: flex;
  flex-direction: column;
  align-items: center;
  position: relative;

  @media (max-width: 900px) {
    height: auto;
  }

`;

const FilterContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  position: absolute;
  top: 2rem;
  right: 2rem;
  gap: 1.5rem;
  z-index: 10;

  @media (max-width: 900px) {
    position: relative;
    top: 0;
    right: 0;
    margin: 2rem;
    width: calc(100% - 4rem);
    justify-content: space-between;
    align-items: center;
  }
`;

const TierRow = styled.div`
  width: 100%;
  display: flex;
  flex: 1;
  border-bottom: 0.4rem solid var(--line-strong);

  @media (min-width: 901px) {
    position: relative;
    container-type: size;
    max-height: calc((100dvh - var(--ad-anchor-h, 0px)) / ${TIER_COUNT});

    &::after {
      content: "";
      position: absolute;
      top: 0;
      right: 0;
      width: 100px;
      height: 100%;
      background: linear-gradient(to right, var(--transparent-white), var(--bg));
    }
  }

  @media (max-width: 900px) {
    flex-direction: column;
  }
`;

const RowHeader = styled.div<{ $backgroundColor: string }>`
  height: 100%;
  aspect-ratio: 1 / 1;
  background: ${(props) => props.$backgroundColor};
  color: var(--shadow-dark);
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 3.3rem;
  font-weight: 700;

  @media (max-width: 900px) {
    width: 100%;
    height: 8rem;
  }
`;

const RowContent = styled.div`
  height: 100%;
  flex: 1;
  padding: 1.5rem 2rem;
  display: flex;
  gap: 2rem;
  width: 100%;

  @media (min-width: 901px) {
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: thin;
    scrollbar-color: var(--white-22) transparent;

    && > * {
      flex-shrink: 0;
      height: calc(100cqh - 3.4rem);
    }

    &::-webkit-scrollbar {
      height: 0.6rem;
    }

    &::-webkit-scrollbar-thumb {
      border-radius: 0.3rem;
      background: var(--white-22);
    }

    &::-webkit-scrollbar-track {
      background: transparent;
    }
  }

  @media (max-width: 900px) {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    padding: 2rem;
  }
`;

const Loading = styled.div`
  height: 100%;
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 2rem;
  font-weight: 500;
`;

interface Props<T> {
  items: T[] | null;
  getScore: (item: T) => number;
  getKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  /** Decides whether an item can be banded into a tier. Items the predicate rejects drop into a neutral unranked row. Defaults to every item being rankable. */
  isRanked?: (item: T) => boolean;
  /** Rendered above the tiers, inside the page shell. */
  filters?: ReactNode;
  /** Rendered after the last tier row, inside the page shell. */
  footer?: ReactNode;
  error?: ReactNode;
  loadingLabel?: string;
  emptyLabel?: string;
}

const TierGrid = <T,>({
  items,
  getScore,
  getKey,
  renderItem,
  isRanked = () => true,
  filters,
  footer,
  error,
  loadingLabel,
  emptyLabel,
}: Props<T>) => {
  const { t } = useTranslation();
  const isEmpty = items === null || items.length === 0;

  // The caller states which items can be banded. Items the predicate rejects
  // land in a neutral unranked row, so the grid never infers rankedness from
  // a score's sign.
  const rankable = isEmpty ? [] : items.filter((item) => isRanked(item));
  const unranked = isEmpty ? [] : items.filter((item) => !isRanked(item));
  const tiers = buildTiers(rankable, getScore);

  return (
    <Page>
      {filters && <FilterContainer>{filters}</FilterContainer>}
      {error ? error : isEmpty ? (
        <Loading role="status" aria-busy={items === null}>{items === null ? (loadingLabel ?? t("common.loading")) : (emptyLabel ?? t("common.noDecks"))}</Loading>
      ) : (
        <>
          {tiers.map((tier) => (
            <TierRow key={tier.label}>
              <RowHeader $backgroundColor={tier.color}>{tier.label}</RowHeader>
              <RowContent>
                {tier.data.map((item) => (
                  <React.Fragment key={getKey(item)}>
                    {renderItem(item)}
                  </React.Fragment>
                ))}
              </RowContent>
            </TierRow>
          ))}
          {unranked.length > 0 && (
            <TierRow key="unranked" data-testid="unranked-row">
              <RowHeader $backgroundColor="var(--unranked, var(--unranked))">?</RowHeader>
              <RowContent>
                {unranked.map((item) => (
                  <React.Fragment key={getKey(item)}>
                    {renderItem(item)}
                  </React.Fragment>
                ))}
              </RowContent>
            </TierRow>
          )}
          {footer}
        </>
      )}
    </Page>
  );
};

export default TierGrid;
