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
import { buildShareContextLine } from "../../app/share-context";
import ShareDeckCode from "../../components/ShareDeckCode";
import ShareDeckOverview from "../../components/ShareDeckOverview";
import { oneSwapAlternatives } from "../../app/deck-diff";
import { MIN_MATCHUP_GAMES } from "../../app/config";
import PageTitle from "../../components/PageTitle";
import AdInContent from "../../ads/AdInContent";
import SeoContent from "../../components/SeoContent";
import { useMarkContentReady } from "../../ads/ContentReadyContext";
import { CARDS_BY_ID } from "../../app/cards-api";
import { LocaleLink } from "../../app/locale-link";
import useDeckHref from "../../app/use-deck-href";
import DeckArt from "../../components/DeckArt";
import { deckDisplayName, variantDisplayName } from "../../app/deck-display";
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
} from "./deck-page.styles";

const Shelf = styled.section`
  width: 100%;
  max-width: 160rem;
  padding: 0 2.4rem;
  margin-top: 3.2rem;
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

const DeckFinderPage = () => {
  const decksState = useDecks();
  const { decks, scoreBaseline, metaShareBySlug } = decksState;
  const { matchupsByName, loading: matchupsLoading, error: matchupsError } = useMatchups();
  const tiers = useDeckTiers(decks);
  const { undoMissing, canUndo, lastRemovedId } = useMissing();
  const { t, i18n } = useTranslation();
  const { window: metaWindow } = useMetaWindow();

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

  if (decksState.status === "loading") return <DeckPageSkeleton showPanel={false} />;
  if (decksState.status === "error") return <Overlay>{t("common.loadError", { message: decksState.error.message })}</Overlay>;

  if (!deck) {
    return (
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
  const heroStats = buildHeroStats({
    t,
    winRatePct: matchupsLoading
      ? "loading"
      : totalMatchup && !matchupsError
        ? Math.round(totalMatchup.winRate * 100)
        : null,
    metaShare: share,
    energyIds: deck.bestList.energyIds,
  });

  return (
    <>
      <PageTitle>{t("header.deckFinderHeading")}</PageTitle>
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
      <StyledDeckPage>
        <CardSection>
          <FinderHelper>{t("deckPage.deckFinderHeader")}</FinderHelper>
          {matchupsError && <MatchupUnavailable>{t("deckPage.matchupsUnavailable")}</MatchupUnavailable>}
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
            model={{
              deckName: deckDisplayName(deck),
              tierLabel: tierForDeck(tiers, deck.id)?.label ?? null,
              tierColour: tierHex(tierForDeck(tiers, deck.id)?.color ?? null),
              winRate: totalMatchup && !matchupsError ? totalMatchup.winRate : null,
              metaShare: share ?? null,
              games: metaShareBySlug?.[deck.name] ? Math.round(metaShareBySlug[deck.name].windowGames) : metaShareBySlug?.[deck.id] ? Math.round(metaShareBySlug[deck.id].windowGames) : null,
              cards: uniqueCards.map((card) => ({
                name: card.name,
                count: cardCounts.get(card.id) ?? 0,
                image: card.image,
              })),
              alternatives: oneSwapAlternatives(deck.bestList, deck.lists, 3).map(({ diff }) => ({
                removed: diff.removed[0]?.name ?? "",
                added: diff.added[0]?.name ?? "",
                removedCount: diff.removed.length,
                addedCount: diff.added.length,
              })),
              strong: (deckMatchups ?? [])
                .filter((m) => m.name !== "Total" && m.totalGames > MIN_MATCHUP_GAMES && m.winRate > 0.6)
                .sort((a, b) => b.winRate - a.winRate)
                .slice(0, 10)
                .map((matchup) => ({ name: variantDisplayName(matchup.name), winRate: matchup.winRate })),
              weak: (deckMatchups ?? [])
                .filter((m) => m.name !== "Total" && m.totalGames > MIN_MATCHUP_GAMES && m.winRate < 0.4)
                .sort((a, b) => a.winRate - b.winRate)
                .slice(0, 10)
                .map((matchup) => ({ name: variantDisplayName(matchup.name), winRate: matchup.winRate })),
              contextLine: buildShareContextLine(t, i18n.language, metaWindow),
            }}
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
