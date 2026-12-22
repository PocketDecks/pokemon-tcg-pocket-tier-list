import styled from "styled-components";
import { tierHex } from "../../components/share-deck-renderer";
import { useTranslation } from "react-i18next";
import { useDecks, useMatchups } from "../../app/use-decks";
import useMissing from "../../app/use-missing";
import {
  relativeToBaseline,
  sortByPowerScore,
} from "../../app/score-baseline";
import DeckCardGrid from "./DeckCardGrid";
import DeckHero from "./DeckHero";
import DeckEmptyState from "./DeckEmptyState";
import { buildHeroStats } from "./hero-stats";
import { uniqueCardsById } from "../../app/unique-cards";
import DeckPageSkeleton from "./DeckPageSkeleton";
import useDeckTiers, { tierForDeck } from "../../app/use-deck-tiers";
import { useMetaWindow } from "../../app/use-meta-window";
import useWindowSearchParam from "../../app/use-window-search-param";
import { useAuth } from "../../app/use-auth";
import {
  EmptyActions,
  EmptyMessage,
  Overlay as FinderOverlay,
  Shrug,
} from "./deck-page.styles";
import { buildShareModel } from "../../app/share-model";
import ShareDeckCode from "../../components/ShareDeckCode";
import ShareDeckOverview from "../../components/ShareDeckOverview";
import PageTitle from "../../components/PageTitle";
import { WindowToggleBar } from "../../components/WindowToggle";
import AdInContent from "../../ads/AdInContent";
import SeoContent from "../../components/SeoContent";
import { useMarkContentReady } from "../../ads/ContentReadyContext";
import { CARDS_BY_ID } from "../../app/cards-api";
import { LocaleLink } from "../../app/locale-link";
import useDeckHref from "../../app/use-deck-href";
import DeckArt from "../../components/DeckArt";
import { deckDisplayName } from "../../app/deck-display";
import { countById } from "../../app/deck-diff";
import {
  CardSection,
  FinderHelper,
  Overlay,
  Strength,
  StrengthFill,
  StrengthLabel,
  StrengthTrack,
  StyledDeckPage,
  MatchupUnavailable,
  DataNotice,
} from "./deck-page.styles";

const Shelf = styled.section`
  width: 100%;
  max-width: 160rem;
  padding: 0 2.4rem;
  margin-top: 3.2rem;

  @media (max-width: 900px) {
    padding: 0 1.6rem;
  }
`;

const ShelfTitle = styled.h2`
  margin-bottom: 1.4rem;
  font-size: 2.2rem;
`;

const ShelfList = styled.ul`
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(20rem, 1fr);
  gap: 1.2rem;
  margin: 0;
  padding: 0 0 0.8rem;
  list-style: none;
  overflow-x: auto;
  scroll-snap-type: x proximity;
`;

const ShelfItem = styled(LocaleLink)`
  display: flex;
  align-items: center;
  gap: 1.2rem;
  height: 100%;
  padding: 1.2rem;
  border: 1px solid var(--line);
  border-radius: 0.8rem;
  background: var(--surface);
  color: inherit;
  text-decoration: none;
  scroll-snap-align: start;

  &:hover {
    border-color: var(--main);
  }
`;

const ShelfBody = styled.span`
  display: grid;
  gap: 0.3rem;
  min-width: 0;
`;

const ShelfName = styled.strong`
  font-size: 1.5rem;
  line-height: 1.3;
`;

const ShelfMeta = styled.span`
  color: var(--text-muted);
  font-size: 1.3rem;
  font-variant-numeric: tabular-nums;
`;

const CutStatus = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1.2rem;
  font-size: 1.5rem;
  color: var(--main);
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

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

const DeckFinderPage = () => {
  const decksState = useDecks();
  const { decks, scoreBaseline, metaShareBySlug, metaShareUnavailable } = decksState;
  const { t, i18n } = useTranslation();
  const { window: metaWindow } = useMetaWindow();
  useWindowSearchParam();
  const { user, loading: authLoading, signInWithGoogle } = useAuth();
  const needsSignIn = !authLoading && user === null;
  const { matchupsByName, loading: matchupsLoading, error: matchupsError } = useMatchups(!authLoading && user !== null);
  const tiers = useDeckTiers(decks);
  const { undoMissing, canUndo, lastRemovedId } = useMissing();

  const lastCutName = lastRemovedId
    ? (CARDS_BY_ID.get(lastRemovedId)?.name ?? null)
    : null;

  const deckHref = useDeckHref();
  const ranked = decks ? sortByPowerScore(decks) : [];
  const deck = ranked[0];
  const shelf = ranked.filter((candidate) => typeof candidate.powerScore === "number").slice(1, 7);

  // Ready (for showing ads) only once a real deck is resolved, never on the
  // loading or "not enough cards" screens.
  useMarkContentReady(!!deck);

  if (authLoading) {
    return (
      <>
        <WindowToggleBar />
        <DeckPageSkeleton showPanel={false} />
      </>
    );
  }

  if (needsSignIn) {
    return (
      <>
        <FinderOverlay>
          <Shrug>{t("deckPage.finderGateShrug")}</Shrug>
          <EmptyMessage>{t("deckPage.finderGateBody")}</EmptyMessage>
          <EmptyActions>
            <UndoButton type="button" onClick={() => void signInWithGoogle()}>
              {t("deckPage.finderGateAction")}
            </UndoButton>
          </EmptyActions>
        </FinderOverlay>
        <SeoContent>
          <h2>{t("deckFinder.heading", { ns: "seo" })}</h2>
          <p>{t("deckFinder.intro", { ns: "seo" })}</p>
          <p>{t("deckFinder.body", { ns: "seo" })}</p>
        </SeoContent>
      </>
    );
  }

  if (decksState.status === "loading") {
    return (
      <>
        <WindowToggleBar />
        <DeckPageSkeleton showPanel={false} />
      </>
    );
  }
  if (decksState.status === "error") {
    return (
      <>
        <WindowToggleBar />
        <Overlay>{t("deckPage.loadUnavailable", { window: t(`window.${metaWindow}`) })}</Overlay>
      </>
    );
  }

  if (!deck) {
    return (
      <>
        <WindowToggleBar />
      <DeckEmptyState
        shrug={t("deckPage.notEnoughShrug")}
        message={
          lastCutName
            ? t("deckPage.notEnoughBody", { card: lastCutName })
            : t("deckPage.notEnoughCards")
        }
        onUndo={undoMissing}
        undoDisabled={!canUndo}
      />
      </>
    );
  }

  const relativeScore =
    typeof deck.powerScore === "number" && scoreBaseline
      ? relativeToBaseline(deck.powerScore, scoreBaseline.powerScore)
      : null;
  const uniqueCards = uniqueCardsById(deck.bestList.cards);
  const cardCounts = countById(deck.bestList.cards);
  const deckMatchups = matchupsByName?.[deck.name];
  const totalMatchup = deckMatchups?.find((m) => m.name === "Total");
  const share = metaShareBySlug?.[deck.name]?.share ?? metaShareBySlug?.[deck.id]?.share;
  const deckMap = new Map((decks ?? []).map((candidate) => [candidate.name, candidate]));
  const heroStats = buildHeroStats({
    t,
    winRatePct: matchupsLoading
      ? "loading"
      : totalMatchup && !matchupsError
        ? Math.round(totalMatchup.winRate * 100)
        : null,
    metaShare: share,
    windowGames: metaShareBySlug?.[deck.name]?.windowGames ?? metaShareBySlug?.[deck.id]?.windowGames ?? null,
    energyIds: deck.bestList.energyIds,
  });

  return (
    <>
      <PageTitle>{t("header.deckFinderHeading")}</PageTitle>
      <WindowToggleBar />
      <DeckHero deck={deck} tier={tierForDeck(tiers, deck.id)} stats={heroStats} titleAs="h2">
        {relativeScore !== null && (
          <Strength>
            <StrengthLabel>
              {t("deckPage.relativeStrength")}{" "}
              {`${(relativeScore * 100).toFixed(0)}%`}
            </StrengthLabel>
            <StrengthTrack
              role="meter"
              aria-label={t("deckPage.relativeStrength")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(relativeScore * 100)}
            >
              <StrengthFill $value={relativeScore} />
            </StrengthTrack>
          </Strength>
        )}
      </DeckHero>
      {metaShareUnavailable && (
        <DataNotice role="status">
          {t("common.metaShareUnavailable", { window: t(`window.${metaWindow}`) })}
        </DataNotice>
      )}
      <StyledDeckPage>
        <CardSection>
          <FinderHelper>{t("deckPage.deckFinderHeader")}</FinderHelper>
          {lastCutName !== null && (
            <CutStatus role="status">
              <span>{t("deckPage.cardRemovedStatus", { card: lastCutName })}</span>
              <UndoButton type="button" onClick={undoMissing} disabled={!canUndo}>
                {t("deckPage.undo")}
              </UndoButton>
            </CutStatus>
          )}
          {matchupsError && (
            <MatchupUnavailable>
              {t("deckPage.matchupsUnavailable", { window: t(`window.${metaWindow}`) })}
            </MatchupUnavailable>
          )}
          <DeckCardGrid cards={uniqueCards} counts={cardCounts} />
          <AdInContent placement="deck" />
          <ShareDeckCode
            deckName={deck.name}
            code={deck.bestList.deckCode}
            energyCount={deck.bestList.energyIds.length}
          />
          <ShareDeckOverview
            deckName={deck.name}
            deckCode={deck.bestList.deckCode}
            model={buildShareModel({
              t,
              language: i18n.language,
              window: metaWindow,
              deck,
              deckName: deckDisplayName(deck),
              tierLabel: tierForDeck(tiers, deck.id)?.label ?? null,
              tierColour: tierHex(tierForDeck(tiers, deck.id)?.color ?? null),
              winRate: totalMatchup ? totalMatchup.winRate : null,
              metaShare: share ?? null,
              games: metaShareBySlug?.[deck.name] ? Math.round(metaShareBySlug[deck.name].windowGames) : metaShareBySlug?.[deck.id] ? Math.round(metaShareBySlug[deck.id].windowGames) : null,
              matchups: deckMatchups,
              matchupsError,
              deckMap,
            })}
          />
        </CardSection>
      </StyledDeckPage>

      {shelf.length > 0 && (
        <Shelf>
          <ShelfTitle>{t("deckPage.moreDecks")}</ShelfTitle>
          <ShelfList>
            {shelf.map((entry) => {
              const share = metaShareBySlug?.[entry.name]?.share ?? metaShareBySlug?.[entry.id]?.share;
              return (
                <li key={entry.id}>
                  <ShelfItem to={deckHref(entry.id)}>
                    <DeckArt src={entry.iconPrimary?.image} size={5.2} />
                    <ShelfBody>
                      <ShelfName>{deckDisplayName(entry)}</ShelfName>
                      <ShelfMeta>
                        {[
                          t("deckHub.winRateCompact", {
                            value: (entry.expectedWinRate * 100).toFixed(0),
                          }),
                          share === undefined
                            ? null
                            : t("deckHub.metaShareCompact", { value: (share * 100).toFixed(1) }),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </ShelfMeta>
                    </ShelfBody>
                  </ShelfItem>
                </li>
              );
            })}
          </ShelfList>
        </Shelf>
      )}

      <SeoContent>
        <h2>{t("deckFinder.heading", { ns: "seo" })}</h2>
        <p>{t("deckFinder.intro", { ns: "seo" })}</p>
        <p>{t("deckFinder.body", { ns: "seo" })}</p>
      </SeoContent>
    </>
  );
};

export default DeckFinderPage;
