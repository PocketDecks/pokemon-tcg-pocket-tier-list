import { useParams } from "react-router";
import { tierHex } from "../../components/share-deck-renderer";
import { useTranslation } from "react-i18next";
import { useMemo } from "react";
import { useDecks, useDeckDetail, useMatchups } from "../../app/use-decks";
import useMissing from "../../app/use-missing";
import { formatCardScore } from "../../app/format-card-score";
import { CARDS_BY_ID } from "../../app/cards-api";
import type { CardType } from "../../app/cards-api";
import DeckCardGrid from "./DeckCardGrid";
import DeckMissingSection from "./DeckMissingSection";
import SwapCollectionTag from "./SwapCollectionTag";
import DeckHeadTags from "./DeckHeadTags";
import DeckHubLink from "./DeckHubLink";
import { MIN_MATCHUP_GAMES } from "../../app/config";
import useIsPremium from "../../app/use-is-premium";
import { DEFAULT_WINDOW, isPremiumWindow } from "../../types/meta-windows";
import { premiumWindowsForSlug } from "../../app/premium-deck-slugs";
import { useMetaWindow } from "../../app/use-meta-window";
import { buildShareModel } from "../../app/share-model";
import useWindowSearchParam from "../../app/use-window-search-param";
import ShareDeckCode from "../../components/ShareDeckCode";
import { WindowToggleBar } from "../../components/WindowToggle";
import ShareDeckOverview from "../../components/ShareDeckOverview";
import Tooltip from "../../components/Tooltip";
import type { MetaShareEntry } from "../../types/pipeline-data";
import NavIcon from "../../components/NavIcon";
import AdInContent from "../../ads/AdInContent";
import SeoContent from "../../components/SeoContent";
import PilotGuideSection from "./PilotGuideSection";
import { useMarkContentReady } from "../../ads/ContentReadyContext";
import { countById, oneSwapAlternatives } from "../../app/deck-diff";
import { deckDisplayName } from "../../app/deck-display";
import DeckHero from "./DeckHero";
import DeckEmptyState from "./DeckEmptyState";
import MatchupListSection from "./MatchupListSection";
import { buildHeroStats } from "./hero-stats";
import { uniqueCardsById } from "../../app/unique-cards";
import DeckPageSkeleton from "./DeckPageSkeleton";
import NotFoundPage from "../not-found/NotFoundPage";
import useDeckTiers, { tierForDeck } from "../../app/use-deck-tiers";
import { useLocaleHref } from "../../app/locale-link";
import {
  cardThumbHeight,
  cardThumbSrcSet,
  cardThumbUrl,
  onDeckThumbError,
} from "../../app/deck-thumb";
import {
  AlternativeSwap,
  BackIcon,
  BackToTierList,
  CompareDeckLink,
  CompareDeckDisabled,
  CardSection,
  DataNotice,
  DeckActions,
  KeyStats,
  KeyStatRow,
  KeyStatValue,
  MatchupSection,
  Matchups,
  Overlay,
  PanelSection,
  StyledDeckPage,
  SubHeader,
  SwapArrow,
  SwapCaveat,
  SwapCount,
  SwapLabel,
  SwapName,
  SwapSide,
  UndoButton,
} from "./deck-page.styles";

const SWAP_THUMB_WIDTH = 240;

const SwapThumb = ({ card }: { card: CardType }) => (
  <img
    src={cardThumbUrl(card.id, SWAP_THUMB_WIDTH)}
    srcSet={cardThumbSrcSet(card.id)}
    sizes="135px"
    width={SWAP_THUMB_WIDTH}
    height={cardThumbHeight(SWAP_THUMB_WIDTH)}
    alt=""
    loading="lazy"
    onError={onDeckThumbError(card.image)}
  />
);

const DeckDetailPage = () => {
  const deckId = useParams().deckId;
  const decksState = useDecks();
  const { decks, metaShareBySlug, metaShareUnavailable } = decksState;
  const { matchupsByName, loading: matchupsLoading, error: matchupsError } = useMatchups();
  const tiers = useDeckTiers(decks);
  const { missingCounts, canUndo, undoMissing, lastRemovedId } = useMissing();
  const { t, i18n } = useTranslation();
  const tierListHref = useLocaleHref("/tier-list");
  const compareHref = useLocaleHref("/compare");
  const isPremium = useIsPremium();
  const { window: metaWindow } = useMetaWindow();
  useWindowSearchParam();

  const { deck, extinct } = useDeckDetail(deckId, missingCounts);
  const lastCutName = lastRemovedId
    ? (CARDS_BY_ID.get(lastRemovedId)?.name ?? null)
    : null;
  const shareEntry: MetaShareEntry | null =
    deck !== null
      ? (metaShareBySlug?.[deck.name] ?? (deckId ? metaShareBySlug?.[deckId] : undefined) ?? null)
      : null;
  const deckMatchups = deck ? matchupsByName?.[deck.name] : undefined;
  const matchupsPending =
    matchupsLoading || (isPremium === null && isPremiumWindow(metaWindow));

  // Ready (for showing ads) only once a real deck is resolved, never on the
  // loading or "not enough cards" screens.
  useMarkContentReady(decksState.status !== "loading" && !!deck);

  // Opponent tiles only; the viewed deck resolves through useDeckDetail. A
  // filter or the paired trim can drop an opponent from `decks`, which
  // validMatchups then filters out rather than crashing on.
  const deckMap = useMemo(
    () => new Map((decks ?? []).map((d) => [d.name, d])),
    [decks]
  );

  const derived = useMemo(() => {
    if (!deck) return null;
    if (extinct) {
      return {
        uniqueCards: [],
        cardCounts: new Map<string, number>(),
        alternatives: [],
        strongAgainst: [],
        weakAgainst: [],
      };
    }
    const uniqueCards = uniqueCardsById(deck.bestList.cards);
    const cardCounts = countById(deck.bestList.cards);
    const alternatives = oneSwapAlternatives(deck.bestList, deck.lists, 3);
    const validMatchups =
      deckMatchups?.filter(
        (m) =>
          m &&
          m.totalGames > MIN_MATCHUP_GAMES &&
          m.name !== deck.name &&
          deckMap.has(m.name)
      ) || [];
    const strongAgainst = validMatchups
      .filter((m) => m.winRate > 0.6)
      .sort((a, b) => {
        const scoreDiff =
          (deckMap.get(b.name)?.score ?? 0) - (deckMap.get(a.name)?.score ?? 0);
        return scoreDiff !== 0 ? scoreDiff : b.winRate - a.winRate;
      })
      .slice(0, 10);
    const weakAgainst = validMatchups
      .filter((m) => m.winRate < 0.4)
      .sort((a, b) => a.winRate - b.winRate)
      .slice(0, 10);
    return {
      uniqueCards,
      cardCounts,
      alternatives,
      strongAgainst,
      weakAgainst,
    };
  }, [deck, deckMap, deckMatchups, extinct]);

  if (decksState.status === "loading") {
    return (
      <>
        <WindowToggleBar />
        <DeckPageSkeleton />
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
  if (!derived || !deck) {
    return (
      <>
        <WindowToggleBar />
        <NotFoundPage />
      </>
    );
  }

  if (extinct) {
    return (
      <>
        <WindowToggleBar />
      <DeckEmptyState
        shrug={t("deckPage.extinctShrug")}
        message={
          lastCutName
            ? t("deckPage.extinctBody", {
                card: lastCutName,
                defaultValue: `That was the last copy of ${lastCutName}. There is no version of this deck left to build.`,
              })
            : t(
                "deckPage.extinctBodyNoCard",
                "Every version of this deck needs a card you have marked as missing. There is nothing left to build."
              )
        }
        onUndo={undoMissing}
      />
      </>
    );
  }

  const { uniqueCards, cardCounts, alternatives, strongAgainst, weakAgainst } =
    derived;

  const totalMatchup = deckMatchups?.find((m) => m.name === "Total");
  const winRatePct = totalMatchup ? Math.round(totalMatchup.winRate * 100) : null;

  const displayName = deckDisplayName(deck);
  const compareParams = new URLSearchParams({ a: deck.id });
  if (metaWindow !== DEFAULT_WINDOW) compareParams.set("window", metaWindow);
  const compareTo = `${compareHref}?${compareParams.toString()}`;
  const compareAllowed =
    isPremium === true || premiumWindowsForSlug(deck.id).length === 0;
  const compareHintId = "compare-supporter-hint";
  const heroStats = buildHeroStats({
    t,
    winRatePct: matchupsLoading ? "loading" : winRatePct,
    metaShare: shareEntry?.share,
    windowGames: shareEntry ? shareEntry.windowGames : null,
    energyIds: deck.bestList.energyIds,
  });

  return (
    <>
      <DeckHeadTags deck={deck} />
      <WindowToggleBar />
      <DeckHero deck={deck} tier={tierForDeck(tiers, deck.id)} stats={heroStats} />
      {metaShareUnavailable && (
        <DataNotice role="status">
          {t("common.metaShareUnavailable", { window: t(`window.${metaWindow}`) })}
        </DataNotice>
      )}
      <DeckActions>
        {compareAllowed ? (
          <CompareDeckLink to={compareTo}>{t("compare.compareThis")}</CompareDeckLink>
        ) : (
          <CompareDeckDisabled type="button" disabled aria-describedby={compareHintId}>
            {t("compare.compareThis")}
          </CompareDeckDisabled>
        )}
        <ShareDeckOverview
          deckName={deck.name}
          deckCode={deck.bestList.deckCode}
          model={buildShareModel({
            t,
            language: i18n.language,
            window: metaWindow,
            deck,
            deckName: displayName,
            tierLabel: tierForDeck(tiers, deck.id)?.label ?? null,
            tierColour: tierHex(tierForDeck(tiers, deck.id)?.color ?? null),
            winRate: winRatePct === null ? null : winRatePct / 100,
            metaShare: shareEntry?.share ?? null,
            games: shareEntry ? Math.round(shareEntry.windowGames) : null,
            matchups: deckMatchups,
            matchupsError,
            deckMap,
          })}
        />
        <DeckHubLink variant={deckId ?? ""} />
        <BackToTierList to={tierListHref}>
          <BackIcon name="arrowRight" size={18} />
          {t("notFound.backToTierList", "Back to the tier list")}
        </BackToTierList>
        {!compareAllowed && (
          <span id={compareHintId} role="note">
            {t("compare.compareSupporterHint")}
          </span>
        )}
      </DeckActions>
      <StyledDeckPage>
        <CardSection>
          <DeckCardGrid cards={uniqueCards} counts={cardCounts} />
          {canUndo && (
            <UndoButton onClick={undoMissing}>{t("deckPage.undo")}</UndoButton>
          )}
          <DeckMissingSection listCardIds={uniqueCards.map((card) => card.id)} />
          <AdInContent placement="deck" />
        </CardSection>
        <PanelSection>
          <Matchups>
            <MatchupSection>
              <SubHeader $backgroundColor="var(--c)">
                {t("deckPage.keyStats")}
              </SubHeader>
              <KeyStats>
                <KeyStatRow>
                  <span>{t("deckPage.powerScore")}</span>
                  <KeyStatValue>
                    {deck.powerScore === null
                      ? t("deckPage.unranked")
                      : deck.powerScore.toFixed(1)}
                  </KeyStatValue>
                  <Tooltip
                    text={t("deckPage.powerScoreTooltip")}
                    ariaLabel={t("deckPage.showTooltip")}
                  />
                </KeyStatRow>
                <KeyStatRow>
                  <span>{t("deckPage.freqScore")}</span>
                  <KeyStatValue>{deck.freqScore.toFixed(1)}</KeyStatValue>
                  <Tooltip
                    text={t("deckPage.freqScoreTooltip")}
                    ariaLabel={t("deckPage.showTooltip")}
                  />
                </KeyStatRow>
                <KeyStatRow>
                  <span>{t("deckPage.metaScore")}</span>
                  <KeyStatValue>
                    {deck.metaScore === null
                      ? t("deckPage.unranked")
                      : deck.metaScore.toFixed(1)}
                  </KeyStatValue>
                  <Tooltip
                    text={t("deckPage.metaScoreTooltip")}
                    ariaLabel={t("deckPage.showTooltip")}
                  />
                </KeyStatRow>
                <KeyStatRow>
                  <span>{t("deckPage.cardScore")}</span>
                  <KeyStatValue>{formatCardScore(deck.strength)}</KeyStatValue>
                  <Tooltip
                    text={t("deckPage.cardScoreTooltip")}
                    ariaLabel={t("deckPage.showTooltip")}
                  />
                </KeyStatRow>
                <KeyStatRow>
                  <span>
                    {t("deckPage.popularity")} ({t(`windowDays.${metaWindow}`)})
                  </span>
                  <KeyStatValue>
                    {shareEntry ? Math.round(shareEntry.windowGames).toLocaleString() : "—"}
                  </KeyStatValue>
                  <Tooltip
                    text={t("deckPage.popularityTooltip", {
                      days: t(`windowDays.${metaWindow}`),
                    })}
                    ariaLabel={t("deckPage.showTooltip")}
                  />
                </KeyStatRow>
              </KeyStats>
            </MatchupSection>

            <MatchupSection>
              <SubHeader $backgroundColor="var(--c)">
                {t("deckPage.shareQrPanel", "Deck Code and QR Code")}
              </SubHeader>
              <ShareDeckCode
                deckName={deck.name}
                code={deck.bestList.deckCode}
                energyCount={deck.bestList.energyIds.length}
              />
            </MatchupSection>

            {alternatives.length > 0 && (
              <MatchupSection>
                <SubHeader $backgroundColor="var(--c)">
                  {t("deckPage.alternatives")}
                </SubHeader>
                <SwapCaveat>
                  {t("deckPage.swapSacrifice", "Every swap is worth less than the card it replaces; a swap only helps while the added card is in your collection.")}
                </SwapCaveat>
                {alternatives.map(({ list, diff }) => (
                  <AlternativeSwap
                    key={`${list.score}-${list.cards.map((c) => c.id).join("-")}`}
                  >
                    <SwapSide $out>
                      <SwapThumb card={diff.removed[0]} />
                      <SwapLabel>
                        <SwapCount $out>{`−${diff.removed.length}`}</SwapCount>
                        <SwapName>{diff.removed[0].name}</SwapName>
                      </SwapLabel>
                    </SwapSide>
                    <SwapArrow aria-hidden="true">
                      <NavIcon name="arrowRight" size={20} />
                    </SwapArrow>
                    <SwapSide $out={false}>
                      <SwapThumb card={diff.added[0]} />
                      <SwapLabel>
                        <SwapCount $out={false}>{`+${diff.added.length}`}</SwapCount>
                        <SwapName>{diff.added[0].name}</SwapName>
                        <SwapCollectionTag addedIds={diff.added.map((card) => card.id)} />
                      </SwapLabel>
                    </SwapSide>
                  </AlternativeSwap>
                ))}
              </MatchupSection>
            )}

            <MatchupListSection
              title={t("deckPage.strongAgainst")}
              headerColour="var(--f)"
              pending={matchupsPending}
              failed={!!matchupsError}
              matchups={strongAgainst}
              decksByName={deckMap}
            />
            <MatchupListSection
              title={t("deckPage.weakAgainst")}
              headerColour="var(--s)"
              pending={matchupsPending}
              failed={!!matchupsError}
              matchups={weakAgainst}
              decksByName={deckMap}
            />
          </Matchups>
        </PanelSection>
      </StyledDeckPage>

      <SeoContent>
        <h2>{t("deckDetail.heading", { ns: "seo", deck: displayName })}</h2>
        <p>
          {t("deckDetail.intro", { ns: "seo", deck: displayName })}{" "}
          <a href={tierListHref}>{t("deckDetail.tierList", { ns: "seo" })}</a>{" "}
          {t("deckDetail.introAfter", { ns: "seo" })}
          {winRatePct !== null
            ? t("deckDetail.winRate", { ns: "seo", winRate: winRatePct })
            : ""}
        </p>
        <p>{t("deckDetail.body", { ns: "seo" })}</p>
        <PilotGuideSection deckId={deckId ?? ""} />
        <p>
          {t("deckDetail.outro", { ns: "seo" })}{" "}
          <a href={tierListHref}>{t("deckDetail.tierList", { ns: "seo" })}</a>{" "}
          {t("deckDetail.outroAfter", { ns: "seo" })}
        </p>
      </SeoContent>
    </>
  );
};

export default DeckDetailPage;
