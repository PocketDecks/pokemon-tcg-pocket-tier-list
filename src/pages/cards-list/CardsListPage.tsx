import useCards from "../../app/use-cards";
import useFilters from "../../app/use-filters";
import useExpansions, { ExpansionType } from "../../app/use-expansions";
import Dropdown from "../../components/Dropdown";
import SeoContent from "../../components/SeoContent";
import { useMarkContentReady } from "../../ads/ContentReadyContext";
import { type ChangeEvent, useRef } from "react";
import { useTranslation } from "react-i18next";
import TierGrid from "../../components/TierGrid";
import PageTitle from "../../components/PageTitle";
import CardIcon from "../../components/CardIcon";
import LastUpdated from "../../components/LastUpdated";
import { QueryErrorNotice, QueryRetryLine } from "../../components/ErrorBoundary";
import { useLocaleHref } from "../../app/locale-link";

const CardsListPage = () => {
  const { t } = useTranslation();
  const tierListHref = useLocaleHref("/tier-list");
  const { cards, error, retry } = useCards(30);
  const heading = useRef<HTMLHeadingElement>(null);
  const retryAndFocus = async () => {
    await retry();
    heading.current?.focus();
  };
  const { expansion, setExpansion } = useFilters();
  const expansions = useExpansions();

  useMarkContentReady(!!cards?.length, !!error || cards !== null);

  const filters = (
    <>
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
      {error && cards && <QueryRetryLine onRetry={() => { void retryAndFocus(); }} />}
      <TierGrid
        items={cards}
        getScore={(c) => c.score}
        getKey={(c) => c.id}
        renderItem={(card) => <CardIcon card={card} />}
        filters={filters}
        error={error && !cards ? <QueryErrorNotice onRetry={() => { void retryAndFocus(); }} /> : undefined}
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
