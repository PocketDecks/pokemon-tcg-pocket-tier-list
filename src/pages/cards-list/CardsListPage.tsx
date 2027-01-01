import useCards from "../../app/use-cards";
import useFilters from "../../app/use-filters";
import useExpansions from "../../app/use-expansions";
import type { ExpansionType } from "../../app/use-expansions";
import Dropdown from "../../components/Dropdown";
import SeoContent from "../../components/SeoContent";
import { useMarkContentReady } from "../../ads/ContentReadyContext";
import { useEffect, useRef } from "react";
import type { ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import TierGrid from "../../components/TierGrid";
import PageTitle from "../../components/PageTitle";
import CardIcon from "../../components/CardIcon";
import LastUpdated from "../../components/LastUpdated";
import { QueryErrorNotice, QueryRetryLine } from "../../components/ErrorBoundary";
import { useLocaleHref } from "../../app/locale-link";
import { useMetaWindow } from "../../app/use-meta-window";
import useWindowSearchParam from "../../app/use-window-search-param";
import WindowToggle from "../../components/WindowToggle";
import useMissing from "../../app/use-missing";
import { CARDS_BY_ID } from "../../app/cards-api";
import styled from "styled-components";

const CutStatus = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
  width: 100%;
  max-width: 160rem;
  margin: 0 0 1.2rem;
  padding: 0 2.4rem;
  font-size: 1.5rem;
  color: var(--main);

  @media (max-width: 900px) {
    padding: 0 1.6rem;
  }
`;

const UndoButton = styled.button`
  min-height: 4.4rem;
  padding: 0 1.6rem;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: transparent;
  color: var(--main);
  font: inherit;
  font-size: 1.4rem;
  font-weight: 600;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--main);
    outline-offset: 3px;
  }

  &:hover {
    border-color: var(--main);
  }
`;

const CardsListPage = () => {
  const { t } = useTranslation();
  const tierListHref = useLocaleHref("/tier-list");
  const { cards, error, retry } = useCards(30);
  const { window: metaWindow } = useMetaWindow();
  useWindowSearchParam();
  const heading = useRef<HTMLHeadingElement>(null);
  const retryAndFocus = async () => {
    await retry();
    heading.current?.focus();
  };
  const { expansion, setExpansion } = useFilters();
  const expansions = useExpansions();
  const { canUndo, undoMissing, lastRemovedId } = useMissing();
  const undoRef = useRef<HTMLButtonElement>(null);
  const previousRemovedId = useRef(lastRemovedId);
  const lastCutName = lastRemovedId ? (CARDS_BY_ID.get(lastRemovedId)?.name ?? null) : null;

  useMarkContentReady(!!cards?.length, !!error || cards !== null);

  useEffect(() => {
    if (lastRemovedId && lastRemovedId !== previousRemovedId.current && document.activeElement === document.body) {
      undoRef.current?.focus();
    }
    previousRemovedId.current = lastRemovedId;
  }, [lastRemovedId]);

  const filters = (
    <>
      <WindowToggle />
      <Dropdown
        value={expansion ?? ""}
        onChange={(e: ChangeEvent<HTMLSelectElement>) => {
          const value = e.target.value;
          setExpansion(value === "" ? null : value);
        }}
      >
        <option value="">{t("common.all")}</option>
        {expansions.map((expansion: ExpansionType) => (
          <option key={expansion.id} value={expansion.id}>
            {expansion.name}
          </option>
        ))}
      </Dropdown>
    </>
  );

  return (
    <>
      <PageTitle ref={heading} tabIndex={-1}>{t("header.cardsListHeading")}</PageTitle>
      {lastCutName !== null && (
        <CutStatus role="status">
          <span>{t("deckPage.cardRemovedStatus", { card: lastCutName })}</span>
          <UndoButton ref={undoRef} type="button" onClick={undoMissing} disabled={!canUndo}>
            {t("deckPage.undo")}
          </UndoButton>
        </CutStatus>
      )}
      {error && cards && <QueryRetryLine onRetry={() => { void retryAndFocus(); }} />}
      <TierGrid
        items={cards}
        getScore={(c) => c.score}
        getKey={(c) => c.id}
        renderItem={(card) => <CardIcon card={card} />}
        filters={filters}
        error={error && !cards ? <QueryErrorNotice onRetry={() => { void retryAndFocus(); }} message={t("loadError.windowUnavailable", { window: t(`window.${metaWindow}`) })} /> : undefined}
        footer={<LastUpdated />}
        emptyLabel={t("common.noCards")}
      />
      <SeoContent>
        <h2>{t("cardsList.heading", { ns: "seo" })}</h2>
        <p>{t("cardsList.intro", { ns: "seo" })}</p>

        <h3>{t("cardsList.scoresHeading", { ns: "seo" })}</h3>
        <p>{t("cardsList.scoresBody", { ns: "seo" })}</p>

        <h3>{t("cardsList.usingHeading", { ns: "seo" })}</h3>
        <p>
          {t("cardsList.usingIntro", { ns: "seo" })}{" "}
          <a href={tierListHref}>{t("cardsList.deckTierList", { ns: "seo" })}</a>{" "}
          {t("cardsList.usingAfter", { ns: "seo" })}
        </p>
      </SeoContent>
    </>
  );
};

export default CardsListPage;
