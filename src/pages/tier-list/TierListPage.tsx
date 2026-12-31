import { Trans, useTranslation } from "react-i18next";
import { useDecks } from "../../app/use-decks";
import { usePublishedGuideLookup } from "../../app/pilot-guide-store";
import { rankedDecks } from "../../app/ranked-deck";
import {
  attackingEnergiesForLists,
  builtOnEnergiesForLists,
  pokemonTypesForLists,
} from "../../app/deck-filters";
import useFilters from "../../app/use-filters";
import { latestBestListExpansion, latestCoveredExpansion } from "../../app/use-expansions";
import { expansionCode } from "../../app/expansion-policy.mjs";
import { LocaleLink } from "../../app/locale-link";
import { useAccountState } from "../../app/use-is-premium";

import { SortBy } from "../../components/FilterContext";
import LastUpdated from "../../components/LastUpdated";
import Dropdown from "../../components/Dropdown";
import SeoContent from "../../components/SeoContent";
import AdInContent from "../../ads/AdInContent";
import { useMarkContentReady } from "../../ads/ContentReadyContext";
import React, { useEffect } from "react";
import type { ChangeEvent } from "react";
import { useMetaWindow } from "../../app/use-meta-window";
import useWindowSearchParam from "../../app/use-window-search-param";
import { queryClient } from "../../app/query-client";
import { decksKey } from "../../app/query-keys";
import TierGrid from "../../components/TierGrid";
import PageTitle from "../../components/PageTitle";
import DeckCard from "../../components/DeckCard";
import WindowToggle from "../../components/WindowToggle";
import styled from "styled-components";

const DeckAmountContainer = styled.label`
  display: flex;
  align-items: center;
  gap: 1.2rem;
  font-size: 1.4rem;
  color: var(--main);
`;

const WindowToggleCorner = styled.div`
  position: sticky;
  top: 1.2rem;
  z-index: 10;
  display: flex;
  justify-content: flex-end;
  pointer-events: none;

  & > * {
    pointer-events: auto;
  }

  @media (max-width: 900px) {
    position: static;
    justify-content: center;
  }
`;

const MobileMeta = styled.div`
  @media (max-width: 900px) {
    margin-top: 2.4rem;
    padding: 1.6rem 2rem 0;
    border-top: 1px solid var(--line);
    width: 100%;
    max-width: 100%;
    box-sizing: border-box;

    & > * {
      min-width: 0;
      max-width: 100%;
    }
  }
`;

const RetryButton = styled.button`
  margin-top: 1.6rem;
  min-height: 4.4rem;
  padding: 0 2.4rem;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  background: transparent;
  color: var(--main);
  font: inherit;
  font-size: 1.6rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    border-color: var(--main);
  }

  &:focus-visible {
    outline: 2px solid var(--main);
    outline-offset: 3px;
  }
`;

const DeckAmountSelect = styled(Dropdown)`
  min-width: 8rem;
`;

const LockedFilters = styled.div`
  display: grid;
  gap: 0.8rem;
  max-width: 52ch;
  color: var(--text-muted);
  font-size: 1.4rem;
  line-height: 1.5;

  p {
    margin: 0;
  }
`;

const MetaShareNotice = styled.p`
  max-width: 68ch;
  margin: 0 0 1.6rem;
  color: var(--text-muted);
  font-size: 1.4rem;
  line-height: 1.5;
`;

const IncludeExContainer = styled.label`
  display: flex;
  align-items: center;
  font-size: 1.4rem;
  color: var(--main);
  cursor: pointer;
  user-select: none;
  gap: 0.8rem;
`;

const IncludeExCheckbox = styled.input.attrs({ type: "checkbox" })`
  width: 1.6rem;
  height: 1.6rem;
  accent-color: var(--f);
  background: var(--bg);
  border: 2px solid var(--main);
  border-radius: 0.3rem;
  margin-left: 0.8rem;
  cursor: pointer;
`;

const TierListPage = () => {
  const decksState = useDecks();
  const { decks, rawDecks, metaShareBySlug, metaShareUnavailable } = decksState;
  const {
    energy,
    setEnergy,
    pokemonType,
    setPokemonType,
    pokemonTypeMode,
    setPokemonTypeMode,
    builtOnEnergy,
    setBuiltOnEnergy,
    includeEx,
    setIncludeEx,
    deckAmount,
    setDeckAmount,
    sortBy,
    setSortBy,
    latestExpansionCards,
    setLatestExpansionCards,
  } = useFilters();
  const { t, i18n } = useTranslation();
  // a deck card advertises a guide only when that deck opens a published
  // guide in the page's active locale, the same eligibility the deck page's
  // pilot guide section applies
  const guideFor = usePublishedGuideLookup(i18n.language.split("-")[0]);
  const { window: metaWindow } = useMetaWindow();
  useWindowSearchParam();
  const newest = latestCoveredExpansion(decks);
  const bestListNewest = latestBestListExpansion(rawDecks);
  const account = useAccountState();

  const ready = decksState.status === "ready" && decksState.decks.length > 0;
  useMarkContentReady(ready);

  const windowLists = (rawDecks ?? []).flatMap((deck) =>
    (deck.lists ?? []).map((list) => list.cards)
  );
  const attackingEnergies = attackingEnergiesForLists(windowLists);
  const builtOnEnergies = builtOnEnergiesForLists(windowLists);
  const pokemonTypes = pokemonTypesForLists(windowLists);

  useEffect(() => {
    if (energy !== null && windowLists.length > 0 && !attackingEnergies.includes(energy)) setEnergy?.(null);
    if (pokemonType !== null && windowLists.length > 0 && !pokemonTypes.includes(pokemonType)) setPokemonType?.(null);
    if (builtOnEnergy !== null && windowLists.length > 0 && !builtOnEnergies.includes(builtOnEnergy)) setBuiltOnEnergy?.(null);
  }, [attackingEnergies, pokemonTypes, builtOnEnergies, energy, pokemonType, builtOnEnergy, windowLists.length, setEnergy, setPokemonType, setBuiltOnEnergy]);

  if (decksState.status === "error") {
    return (
      <>
        <MobileMeta>
          <LastUpdated />
          <WindowToggleCorner>
            <WindowToggle />
          </WindowToggleCorner>
        </MobileMeta>
        <div role="alert">{t("common.loadErrorWindow", { window: t(`window.${metaWindow}`), message: decksState.error.message })}</div>
        <RetryButton
          type="button"
          onClick={() => {
            void queryClient.refetchQueries({ queryKey: decksKey(metaWindow) });
          }}
        >
          {t("loadError.retry")}
        </RetryButton>
      </>
    );
  }

  const energyOptions = (
    <>
      <option value="">{t("energyDropdown.all")}</option>
      {attackingEnergies.map((type) => (
        <option key={type} value={type}>
          {t(`energyDropdown.${type}`)}
        </option>
      ))}
    </>
  );

  const supporterFilters = account === "supporter" ? (
        <>
          <Dropdown
            aria-label={t("filter.pokemonType")}
            value={pokemonType ?? ""}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => {
              const value = e.target.value;
              setPokemonType(value === "" ? null : value);
            }}
          >
            <option value="">{t("filter.pokemonTypeAny")}</option>
            {pokemonTypes.map((type) => (
              <option key={type} value={type}>
                {t(`energyDropdown.${type}`)}
              </option>
            ))}
          </Dropdown>
          <Dropdown
            aria-label={t("filter.pokemonTypeMode")}
            value={pokemonTypeMode}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => {
              const mode = e.target.value;
              if (mode === "include" || mode === "exclude") setPokemonTypeMode(mode);
            }}
          >
            <option value="include">{t("filter.includeType")}</option>
            <option value="exclude">{t("filter.excludeType")}</option>
          </Dropdown>
          <Dropdown
            aria-label={t("filter.builtOnEnergy")}
            value={builtOnEnergy ?? ""}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => {
              const value = e.target.value;
              setBuiltOnEnergy(value === "" ? null : value);
            }}
          >
            <option value="">{t("filter.builtOnEnergyAny")}</option>
            {builtOnEnergies.map((type) => (
              <option key={type} value={type}>
                {t(`energyDropdown.${type}`)}
              </option>
            ))}
          </Dropdown>
          <Dropdown
            aria-label={t("filter.attackingEnergy")}
            value={energy ?? ""}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => {
              const value = e.target.value;
              setEnergy(value === "" ? null : value);
            }}
          >
            {energyOptions}
          </Dropdown>
          <IncludeExContainer>
            {t("filter.includeEx")}
            <IncludeExCheckbox
              type="checkbox"
              checked={includeEx}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setIncludeEx(e.target.checked)}
            />
          </IncludeExContainer>
          <DeckAmountContainer>
            {t("filter.deckAmount")}
            <DeckAmountSelect
              value={deckAmount}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setDeckAmount(Number(e.target.value))}
            >
              {[10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((amount) => (
                <option key={amount} value={amount}>
                  {amount}
                </option>
              ))}
            </DeckAmountSelect>
          </DeckAmountContainer>
          <DeckAmountContainer>
            {t("filter.sortBy")}
            <DeckAmountSelect
              value={sortBy}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                const next = Object.values(SortBy).find((option) => option === e.target.value);
                if (next !== undefined) setSortBy(next);
              }}
            >
              {[SortBy.POWER, SortBy.META, SortBy.SCORE, SortBy.POPULARITY, SortBy.STRENGTH].map(
                (sortByOption) => (
                  <option key={sortByOption} value={sortByOption}>
                    {t(`filter.${sortByOption}`)}
                  </option>
                )
              )}
            </DeckAmountSelect>
          </DeckAmountContainer>
          <DeckAmountContainer>
            {t("filter.latestExpansionCards")}
            <DeckAmountSelect
              value={latestExpansionCards ?? ""}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                const value = e.target.value;
                setLatestExpansionCards(value === "" ? null : Number(value));
              }}
            >
              <option value="">{t("filter.latestExpansionCardsAny")}</option>
              {[2, 6, 12].map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </DeckAmountSelect>
          </DeckAmountContainer>
        </>
  ) : (
    <LockedFilters>
      <p>{t(account === "free" ? "filter.freeAccountExplanation" : "filter.supporterExplanation")}</p>
    </LockedFilters>
  );

  return (
    <>
      <PageTitle>
        {newest
          ? t("header.tierListHeading", { name: newest.name, id: expansionCode(newest.id) })
          : t("header.tierListGeneric")}
      </PageTitle>
      {metaShareUnavailable && (
        <MetaShareNotice role="status">
          {t("common.metaShareUnavailable", { window: t(`window.${metaWindow}`) })}
        </MetaShareNotice>
      )}
      <WindowToggleCorner>
        <WindowToggle />
      </WindowToggleCorner>
      <TierGrid
        items={decks ? rankedDecks(decks) : null}
        getScore={(d) => d.powerScore}
        getKey={(d) => d.id}
        renderItem={(deck) => (
          <DeckCard
            deck={deck}
            metaShare={metaShareBySlug?.[deck.id] ?? null}
            metaShareLabel={t("tierList.metaShare")}
            guideLabel={guideFor(deck.id) ? t("tierList.guideAvailable") : null}
          />
        )}
        filters={supporterFilters}
        footer={<AdInContent placement="tierList" mobileOnly />}
      />
      <MobileMeta>
        <LastUpdated />
      </MobileMeta>
      <SeoContent>
        <h2>{t("tierList.heading", { ns: "seo" })}</h2>
        <p>{t("tierList.intro", { ns: "seo" })}</p>
        {bestListNewest && (
          <p>
            <Trans
              i18nKey="tierList.expansionLink"
              ns="seo"
              values={{ name: bestListNewest.name }}
              components={[<LocaleLink key="expansion" to={`/expansion-list/${bestListNewest.id}`} />]}
            />
          </p>
        )}
        <p>{t("tierList.calcBody", { ns: "seo" })}</p>
      </SeoContent>
    </>
  );
};

export default TierListPage;