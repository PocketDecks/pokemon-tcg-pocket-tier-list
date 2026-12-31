import styled from "styled-components";
import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useMarkContentReady } from "../../ads/ContentReadyContext";
import { archiveForHub } from "../../app/deck-archive";
import { rawDeckId, resolveDeckDetail } from "../../app/deck-resolution";
import { LocaleLink, useLocaleHref } from "../../app/locale-link";
import useDeckHref from "../../app/use-deck-href";
import { hubDisplayName, hubSeenRange } from "../../app/deck-archetype";
import { deckDisplayName, variantDisplayName } from "../../app/deck-display";
import { deckArchetypeSlug } from "../../app/deck-archetype";
import { useDecks, useMatchups } from "../../app/use-decks";
import { useMetaWindow } from "../../app/use-meta-window";
import { dateLocale } from "../../app/format-rankings-date";
import { comparePowerDescending } from "../../app/ranked-deck";
import { useHubFile } from "../../app/use-hub-file";
import { useAccountState } from "../../app/use-is-premium";
import { CARDS_BY_ID } from "../../app/cards-api";
import { matrixColourFor, matrixInk } from "../../app/matrix-colour";
import { useTheme } from "../../app/use-theme";
import { matrixScale } from "../../styles/theme-tokens";
import { MIN_MATCHUP_GAMES } from "../../app/config";
import { newestCoveredExpansion } from "../../app/expansion-feed.mjs";
import { isListedExpansion } from "../../app/expansion-policy.mjs";
import { ALL_EXPANSIONS } from "../../app/constants";
import DeckArt from "../../components/DeckArt";
import WindowToggle from "../../components/WindowToggle";
import Dropdown from "../../components/Dropdown";
import useWindowSearchParam from "../../app/use-window-search-param";
import SeoContent from "../../components/SeoContent";
import DeckHubHeadTags from "./DeckHubHeadTags";
import type { HubHeadStatus } from "./DeckHubHeadTags";
import CoreCardSection from "./CoreCardSection";
import NotFoundPage from "../not-found/NotFoundPage";
import {
  aggregateCards,
  archiveErasForRecord,
  visibleArchiveRecords,
  archetypeTotals,
  isFoldedCard,
  resolvableListCount,
  sharedCoreCards,
  hubPeak,
  mostIncluded,
  newestFirst,
  pickMatchups,
  similarDecks,
} from "./hub-content";

const Page = styled.div`
  width: 100%;
  max-width: 100rem;
  margin: 0 auto;
  padding: 4rem 2.4rem 8rem;
  box-sizing: border-box;

  @media (max-width: 900px) {
    padding: 3.2rem 1.6rem 6.4rem;
  }
`;

const Header = styled.header`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-bottom: 2.8rem;
`;

const Title = styled.h1`
  font-size: clamp(2.8rem, 5vw, 4.8rem);
  line-height: 1.1;
`;


const HubHero = styled.div`
  display: flex;
  align-items: center;
  gap: 2rem;
  margin-bottom: 2.4rem;
  min-width: 0;

  @media (max-width: 600px) {
    gap: 1.4rem;
  }
`;

const HubHeroArt = styled.span`
  display: flex;
  flex-shrink: 0;

  & > * {
    border-radius: 1.2rem;
  }

  @media (max-width: 600px) {
    & > * {
      width: 5.6rem;
      height: 5.6rem;
    }
  }
`;

const HubHeroBody = styled.div`
  min-width: 0;
  display: grid;
  gap: 0.8rem;
`;

const Summary = styled.p`
  max-width: 68ch;
  color: var(--text-muted);
  font-size: 1.7rem;
  line-height: 1.6;
`;

const History = styled.p`
  color: var(--text-muted);
  font-size: 1.4rem;
  font-variant-numeric: tabular-nums;
`;

const Stats = styled.dl`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 0 0 0.6rem;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);

  @media (min-width: 760px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
`;

const Stat = styled.div`
  display: grid;
  gap: 0.6rem;
  padding: 2rem 2rem 1.8rem 0;

  @media (min-width: 760px) {
    & + & {
      padding-left: 2rem;
      border-left: 1px solid var(--line);
    }
  }

  @media (max-width: 759px) {
    &:nth-child(2n) {
      padding-left: 2rem;
      border-left: 1px solid var(--line);
    }

    &:nth-child(n + 3) {
      border-top: 1px solid var(--line);
    }
  }
`;

const StatValue = styled.dd`
  order: -1;
  margin: 0;
  font-size: 3rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  line-height: 1;
`;

const StatLabel = styled.dt`
  color: var(--text-muted);
  font-size: 1.1rem;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
`;

const List = styled.div`
  display: grid;
  margin-top: 2.4rem;
  border-top: 1px solid var(--line);
`;

const Variant = styled(LocaleLink)`
  display: flex;
  align-items: center;
  gap: 1.6rem;
  padding: 1.8rem 0;
  border-bottom: 1px solid var(--line);
  color: inherit;
  text-decoration: none;

  &:hover strong {
    color: var(--main);
  }
`;

const VariantArt = styled.span`
  display: flex;
  flex-shrink: 0;

  & > * {
    border-radius: 0.8rem;
  }

  & > * + * {
    margin-left: -1.2rem;
    box-shadow: 0 0 0 2px var(--bg);
  }

  @media (max-width: 560px) {
    & > * {
      width: 5.6rem;
      height: 5.6rem;
    }
  }
`;

const VariantBody = styled.span`
  display: grid;
  gap: 0.4rem;
  min-width: 0;
`;

const VariantName = styled.strong`
  display: block;
  margin-bottom: 0.6rem;
  font-size: 1.8rem;
`;

const VariantMeta = styled.span`
  color: var(--text-muted);
  font-size: 1.4rem;
`;

const Section = styled.section`
  display: grid;
  gap: 1.6rem;
  margin-top: 5.6rem;
`;

const SectionTitle = styled.h2`
  display: flex;
  align-items: center;
  gap: 1.8rem;
  font-size: 1.2rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--text-muted);

  &::after {
    content: "";
    flex: 1;
    height: 1px;
    background: var(--line);
  }
`;

const AggregateGroup = styled.h3`
  margin: 2.4rem 0 1rem;
  color: var(--text-muted);
  font-size: 1.2rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
`;

const AggregateRow = styled.li`
  display: flex;
  align-items: center;
  gap: 1.2rem;
  padding: 1rem 0;
  border-bottom: 1px solid var(--line);
  font-size: 1.5rem;
  min-width: 0;

  @media (max-width: 600px) {
    flex-wrap: wrap;
    row-gap: 0.4rem;
  }
`;

const AggregateName = styled.span`
  flex: 1 1 auto;
  min-width: 0;
`;

const AggregateFigure = styled.span`
  flex-shrink: 0;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  text-align: right;

  @media (max-width: 600px) {
    flex-shrink: 1;
    flex-basis: 100%;
    min-width: 0;
    overflow-wrap: anywhere;
    text-align: left;
  }
`;

const AggregateIcon = styled.span`
  display: inline-flex;
  flex-shrink: 0;
  border-radius: 0.5rem;
  overflow: hidden;
  background: var(--fill-hover);
  align-self: center;
`;

const FoldButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.8rem;
  min-height: 4.4rem;
  margin-top: 1.6rem;
  padding: 0.8rem 1.6rem;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  background: transparent;
  color: var(--main);
  font: inherit;
  font-size: 1.4rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background: var(--fill-hover);
  }
`;

const SubTitle = styled.h3`
  margin-bottom: 0.6rem;
  color: var(--text-muted);
  font-size: 1.2rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
`;

const Columns = styled.div`
  display: grid;
  gap: 2.4rem;

  @media (min-width: 900px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const Rows = styled.ul`
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--line);
`;

const Row = styled.li`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1.6rem;
  padding: 1.3rem 0;
  border-bottom: 1px solid var(--line);
  font-size: 1.5rem;

  & > span:last-child {
    flex-shrink: 0;
    font-variant-numeric: tabular-nums;
  }
`;

const RateChip = styled.span<{ $bg: string; $ink: string }>`
  display: inline-flex;
  align-items: baseline;
  gap: 0.5ch;
  padding: 0.25rem 0.7rem;
  border-radius: 0.4rem;
  background: ${(props) => props.$bg};
  color: ${(props) => props.$ink};
  font-size: 1.4rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
`;

const HistoryRow = styled(LocaleLink)`
  display: grid;
  gap: 0.6rem;
  padding: 1.4rem 0;
  border-bottom: 1px solid var(--line);
  color: inherit;
  text-decoration: none;

  &:hover strong {
    color: var(--main);
  }
`;

const DeckRow = styled(LocaleLink)`
  display: flex;
  align-items: center;
  gap: 1.4rem;
  padding: 1.1rem 0;
  border-bottom: 1px solid var(--line);
  color: inherit;
  text-decoration: none;

  &:hover strong {
    color: var(--main);
  }

  &:hover span[aria-hidden] {
    color: var(--main);
    transform: translateX(0.2rem);
  }
`;

const DeckRowBody = styled.span`
  display: grid;
  gap: 0.4rem;
  min-width: 0;
  margin-right: auto;

  & > strong {
    margin-bottom: 0;
  }
`;

const Chevron = styled.span`
  color: var(--text-subtle);
  font-size: 1.8rem;
  transition: color 150ms ease-out, transform 150ms ease-out;
`;

const StaticRow = styled.div`
  display: grid;
  gap: 0.6rem;
  padding: 1.4rem 0;
  border-bottom: 1px solid var(--line);
`;

const HistoryHead = styled.span`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1.2rem;
  font-size: 1.6rem;

  & > span {
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
`;

const Muted = styled.p`
  color: var(--text-muted);
  font-size: 1.4rem;
`;

const HubNotice = styled.p`
  margin: 0 0 1.6rem;
  padding: 1.2rem 1.4rem;
  border: 1px solid var(--line-strong);
  border-radius: 1rem;
  background: var(--surface-sunk);
  color: var(--text-muted);
  font-size: 1.4rem;
  line-height: 1.5;
`;

const ArchiveEraControls = styled.div`
  display: grid;
  gap: 0.8rem;
  margin: 0 0 1.6rem;
  max-width: 42rem;
`;

const ArchiveEraLabel = styled.label`
  color: var(--text-muted);
  font-size: 1.3rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
`;

const Actions = styled.nav`
  display: flex;
  flex-wrap: wrap;
  gap: 1.2rem;
  margin-top: 3rem;
`;

const Action = styled(Link)`
  display: inline-flex;
  align-items: center;
  min-height: 4.4rem;
  color: var(--main);
  font-size: 1.4rem;
  font-weight: 600;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 0.2rem;
  }
`;

const formatDate = (date: string, language: string) =>
  new Intl.DateTimeFormat(dateLocale(language), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

const percent = (value: number) => (value * 100).toFixed(1);

const shareText = (value: number) => (value > 0 && value < 0.0005 ? "<0.1" : percent(value));

const HubPage = () => {
  const { deckId: hubSlug } = useParams();
  const { status, decks, rawDecks, currentDeckIds, metaShareBySlug, metaShareUnavailable } = useDecks();
  const { matchupsByName, loading: matchupsLoading, error: matchupsError } = useMatchups();
  const { window: metaWindowForHub } = useMetaWindow();
  useWindowSearchParam();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showAllAggregated, setShowAllAggregated] = useState(false);
  const requestedArchiveEra = searchParams.get("era") ?? "";
  const setArchiveEra = (nextEra: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextEra === "") next.delete("era");
    else next.set("era", nextEra);
    setSearchParams(next, { replace: true });
  };
  const previousHubSlug = useRef<string | undefined>(hubSlug);
  useEffect(() => {
    if (previousHubSlug.current === hubSlug) return;
    previousHubSlug.current = hubSlug;
    setShowAllAggregated(false);
  }, [hubSlug]);
  const account = useAccountState();
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const scale = matrixScale[theme];
  const cellColour = matrixColourFor(scale);
  const tierListHref = useLocaleHref("/tier-list");
  const deckHref = useDeckHref();
  const deckFinderHref = useLocaleHref("/deck");
  const variants = hubSlug ? archiveForHub(hubSlug) : [];
  const hubQuery = useHubFile(hubSlug);
  const hub = hubQuery.data;
  const liveBySlug = new Map((decks ?? []).map((deck) => [deck.id, deck]));
  const currentById = new Map((rawDecks ?? []).map((deck) => [rawDeckId(deck), deck]));
  const currentIdSet = new Set(
    (currentDeckIds ?? []).filter((id) => {
      const raw = currentById.get(id);
      return raw !== undefined && resolveDeckDetail([raw], id, {}) !== null;
    })
  );
  const deckByName = new Map((decks ?? []).map((deck) => [deck.name, deck]));
  const liveNames = new Set((decks ?? []).map((deck) => deck.name));
  const liveVariants = variants
    .filter((entry) => liveBySlug.has(entry.variant) || currentIdSet.has(entry.variant))
    .sort((a, b) => {
      const aDeck = liveBySlug.get(a.variant) ?? currentById.get(a.variant);
      const bDeck = liveBySlug.get(b.variant) ?? currentById.get(b.variant);
      if (!aDeck || !bDeck) return 0;
      return comparePowerDescending(aDeck, bDeck);
    });
  const latest = newestCoveredExpansion(ALL_EXPANSIONS, decks);
  const contentReady =
    variants.length === 0 || ((hub !== undefined || hubQuery.isError) && !matchupsLoading);
  useMarkContentReady(status !== "loading" && contentReady);

  if (!hubSlug || variants.length === 0) return <NotFoundPage />;

  const name = hubDisplayName(variants);
  const seen = hubSeenRange(variants);
  const headStatus: HubHeadStatus =
    decks === null ? "unknown" : liveVariants.length > 0 ? "live" : "retired";
  const records = hub?.variants ?? [];
  const datedExpansions = ALL_EXPANSIONS
    .filter((expansion) => expansion.release_date && isListedExpansion(expansion))
    .sort((a, b) => (a.release_date as string).localeCompare(b.release_date as string));
  const archiveEras = datedExpansions.map((expansion, index) => ({
    id: expansion.id,
    name: expansion.name,
    start: expansion.release_date as string,
    end: datedExpansions[index + 1]?.release_date ?? null,
  }));
  const erasWithRecords = new Set(
    records.flatMap((record) => archiveErasForRecord(record, archiveEras))
  );
  const offeredArchiveEras = archiveEras.filter((era) => erasWithRecords.has(era.id));
  const selectedArchiveEra = offeredArchiveEras.some((era) => era.id === requestedArchiveEra)
    ? requestedArchiveEra
    : "";
  const visibleRecords = account === "supporter" && selectedArchiveEra !== ""
    ? visibleArchiveRecords(records, selectedArchiveEra, archiveEras)
    : records;
  const recordSeen = hubSeenRange(records.length > 0 ? records : variants);
  const strongest = liveVariants[0];
  const strongestDeck = strongest
    ? liveBySlug.get(strongest.variant) ?? currentById.get(strongest.variant)
    : undefined;
  const strongestRaw = strongest ? currentById.get(strongest.variant) : undefined;
  const strongestResolved = strongest
    ? (liveBySlug.get(strongest.variant) ??
      (strongestRaw ? resolveDeckDetail([strongestRaw], strongest.variant, {})?.deck : undefined))
    : undefined;
  const strongestShare = strongest ? metaShareBySlug?.[strongest.variant]?.share : undefined;
  const coreCards = sharedCoreCards(records.map((record) => record.cards));
  const namedCore = coreCards.flatMap((card) => {
    const entry = CARDS_BY_ID.get(card.id);
    return entry ? [{ ...card, name: entry.name, image: entry.image }] : [];
  });
  const coreIds = new Set(coreCards.map((card) => card.id));
  const publishedLists = (rawDecks ?? [])
    .filter((deck) => deckArchetypeSlug(deck.name) === hubSlug)
    .flatMap((deck) => (deck.lists ?? []).map((list) => list.cards));
  const aggregateTotal = resolvableListCount(publishedLists, (id) => {
    const card = CARDS_BY_ID.get(id);
    return card ? { supertype: card.supertype, subtype: card.type } : undefined;
  });
  const aggregated = aggregateCards(publishedLists, (id) => {
    const card = CARDS_BY_ID.get(id);
    return card ? { supertype: card.supertype, subtype: card.type } : undefined;
  });
  const visibleAggregated = showAllAggregated
    ? aggregated
    : aggregated.filter((row) => !isFoldedCard(row.percent));
  const foldedCount = aggregated.length - visibleAggregated.length;
  const matchups = strongestDeck
    ? pickMatchups(matchupsByName?.[strongestDeck.name], strongestDeck.name, liveNames, MIN_MATCHUP_GAMES, 3)
    : { best: [], worst: [] };
  const hasMatchups = matchups.best.length + matchups.worst.length > 0;
  const similar = similarDecks(decks ?? [], coreIds, hubSlug, 3);
  const peak = hubPeak(records);
  const topCards = mostIncluded(namedCore, 3).map((card) => card.name);
  const expansionName = latest?.name ?? t("deckHub.expansionFallback");
  const totals = archetypeTotals(
    liveVariants.map((entry) => {
      const deck = liveBySlug.get(entry.variant) ?? currentById.get(entry.variant);
      const total = deck ? matchupsByName?.[deck.name]?.find((m) => m.name === "Total") : undefined;
      const shareEntry = metaShareBySlug?.[entry.variant];
      return {
        winRate: total ? total.winRate : null,
        totalGames: total ? total.totalGames : null,
        share: shareEntry ? shareEntry.share : null,
        windowGames: shareEntry ? shareEntry.windowGames : null,
      };
    }),
    metaShareBySlug
      ? Object.values(metaShareBySlug).reduce((sum, e) => sum + e.windowGames, 0)
      : null
  );
  const liveStatus = decks === null
    ? null
    : totals?.winRate !== null && totals?.winRate !== undefined && totals.shareOfField !== null
    ? t("hub.liveStatus", {
        ns: "seo",
        variants: totals.variants,
        winRate: percent(totals.winRate),
        metaShare: shareText(totals.shareOfField),
      })
    : totals?.winRate !== null && totals?.winRate !== undefined
    ? t("hub.liveStatusObserved", {
        ns: "seo",
        variants: totals.variants,
        winRate: percent(totals.winRate),
      })
    : strongestDeck
    ? t("hub.liveStatusStrongest", {
        ns: "seo",
        winRate: percent(strongestDeck.expectedWinRate),
      })
    : latest
      ? t("hub.retiredStatus", {
          ns: "seo",
          name,
          lastSeen: formatDate(recordSeen.lastSeen, i18n.language),
          expansion: latest.name,
        })
      : t("hub.retiredStatusGeneric", {
          ns: "seo",
          name,
          lastSeen: formatDate(recordSeen.lastSeen, i18n.language),
        });
  const overview =
    peak === null
      ? null
      : t("hub.overview", {
          ns: "seo",
          count: records.length,
          name,
          firstSeen: formatDate(recordSeen.firstSeen, i18n.language),
          peakShare: shareText(peak.share),
          peakDate: formatDate(peak.date, i18n.language),
        });
  const coreSentence =
    topCards.length === 0
      ? null
      : t("hub.coreCards", {
          ns: "seo",
          cards: new Intl.ListFormat(i18n.language, { style: "long", type: "conjunction" }).format(topCards),
        });

  const stats: { label: string; value: string; note?: string }[] = [];
  if (totals?.winRate !== null && totals?.winRate !== undefined) {
    stats.push({
      label: t("deckHub.statWinRate"),
      value: `${percent(totals.winRate)}%`,
      note: t("deckHub.combinedNote", { games: totals.totalGames }),
    });
  } else if (strongestDeck) {
    stats.push({
      label: t("deckHub.variantWinRate"),
      value: `${percent(strongestDeck.expectedWinRate)}%`,
      note: t("deckHub.variantWinRateNote"),
    });
  }
  if (totals?.shareOfField !== null && totals?.shareOfField !== undefined) {
    stats.push({
      label: t("deckHub.statMetaShare"),
      value: `${shareText(totals.shareOfField)}%`,
      note: t("deckHub.combinedShareNote", {
        variants: totals.shareVariants,
        games: totals.shareGames,
        field: totals.fieldGames,
      }),
    });
  } else if (strongestShare !== undefined) {
    stats.push({
      label: t("deckHub.variantShare"),
      value: `${shareText(strongestShare)}%`,
      note: t("deckHub.variantShareNote"),
    });
  }
  if (peak !== null) {
    stats.push({
      label: t("deckHub.statPeakShare"),
      value: `${shareText(peak.share)}%`,
      note: formatDate(peak.date, i18n.language),
    });
  }
  if (records.length > 0) {
    stats.push({
      label: t("deckHub.statVariants"),
      value: String(records.length),
      note: t("deckHub.seenFrom", {
        from: formatDate(recordSeen.firstSeen, i18n.language),
        to: formatDate(recordSeen.lastSeen, i18n.language),
      }),
    });
  }

    const renderMatchups = (list: { name: string; winRate: number }[]) =>
    list.map((matchup) => {
      const fill = cellColour(matchup.winRate);
      return (
        <Row key={matchup.name}>
          <span>{variantDisplayName(matchup.name, deckByName.get(matchup.name))}</span>
          <RateChip $bg={fill} $ink={matrixInk(scale, fill)}>{`${percent(matchup.winRate)}%`}</RateChip>
        </Row>
      );
    });

  return (
    <Page>
      <DeckHubHeadTags name={name} slug={hubSlug ?? ""} status={headStatus} />
      <Header>
        <HubHero>
          <HubHeroArt aria-hidden="true">
            {strongestResolved && <DeckArt src={strongestResolved.iconPrimary?.image} size={7.2} />}
          </HubHeroArt>
          <HubHeroBody>
            <Title>{t("deckHub.title", { name })}</Title>
          </HubHeroBody>
        </HubHero>
        <WindowToggle />
        {status === "loading" ? null : decks === null ? (
          <Summary>{t("deckHub.unavailable", { window: t(`window.${metaWindowForHub}`) })}</Summary>
        ) : liveVariants.length > 0 ? (
          <Summary>{t("deckHub.liveSummary", { count: liveVariants.length })}</Summary>
        ) : (
          <Summary>
            {t("deckHub.notInMeta", { expansion: expansionName })}
          </Summary>
        )}
        <History>
          {t("deckHub.seenFrom", {
            from: formatDate(seen.firstSeen, i18n.language),
            to: formatDate(seen.lastSeen, i18n.language),
          })}
        </History>
      </Header>
      {metaShareUnavailable && (
        <HubNotice role="status">
          {t("common.metaShareUnavailable", { window: t(`window.${metaWindowForHub}`) })}
        </HubNotice>
      )}
      {matchupsError && (
        <HubNotice role="status">
          {t("deckPage.matchupsUnavailable", { window: t(`window.${metaWindowForHub}`) })}
        </HubNotice>
      )}
      {stats.length > 0 && (
        <Stats>
          {stats.map((stat) => (
            <Stat key={stat.label}>
              <StatLabel>{stat.label}</StatLabel>
              <StatValue>{stat.value}</StatValue>
              {stat.note === undefined ? null : <VariantMeta>{stat.note}</VariantMeta>}
            </Stat>
          ))}
        </Stats>
      )}
      {liveVariants.length > 0 && (
        <List>
          {liveVariants.map((entry) => {
            const live = liveBySlug.get(entry.variant);
            const raw = currentById.get(entry.variant);
            const deck = live ?? raw;
            const resolved = live ?? (raw ? resolveDeckDetail([raw], entry.variant, {})?.deck : undefined);
            const share = metaShareBySlug?.[entry.variant]?.share;
            return (
              <Variant key={entry.variant} to={deckHref(entry.variant)}>
                <VariantArt aria-hidden="true">
                  <DeckArt src={resolved?.iconPrimary?.image} size={7.2} />
                  {resolved?.iconSecondary && <DeckArt src={resolved.iconSecondary.image} size={7.2} />}
                </VariantArt>
                <VariantBody>
                  <VariantName>{variantDisplayName(entry.name, deck)}</VariantName>
                  <VariantMeta>
                    {[
                      deck ? t("deckHub.expectedWinRate", { ns: "seo", value: (deck.expectedWinRate * 100).toFixed(1) }) : null,
                      share === undefined ? null : t("deckHub.metaShare", { value: shareText(share) }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </VariantMeta>
                </VariantBody>
              </Variant>
            );
          })}
        </List>
      )}
      {(hub || hubQuery.isError) && (
        <>
          {hubQuery.isError ? (
            <Section>
              <SectionTitle>{t("deckHub.cardBreakdown")}</SectionTitle>
              <Muted>{t("deckHub.cardBreakdownUnavailable", { window: t(`window.${metaWindowForHub}`) })}</Muted>
            </Section>
          ) : (
          <>
          <Section>
            <SectionTitle>{t("deckHub.coreCardsShared")}</SectionTitle>
            <Muted>{t("deckHub.coreScope", { count: records.length })}</Muted>
            <CoreCardSection
              cards={namedCore}
              empty={<Muted>{t("deckHub.noSharedCoreCards")}</Muted>}
            />
          </Section>
          <Section>
            <SectionTitle>{t("deckHub.cardBreakdown")}</SectionTitle>
            {status === "loading" ? (
              <Muted>{t("common.loading")}</Muted>
            ) : status === "error" ? (
              <Muted>{t("deckHub.unavailable", { window: t(`window.${metaWindowForHub}`) })}</Muted>
            ) : aggregateTotal === 0 ? (
              <Muted>{t("deckHub.noPublishedLists")}</Muted>
            ) : (
              <>
                <Muted>
                  {t("deckHub.cardBreakdownScope", {
                    total: aggregateTotal,
                    window: t(`window.${metaWindowForHub}`),
                  })}
                </Muted>
                {(["Pokemon", "Supporter", "Item", "Tool", "Stadium", "Other"] as const).map((group) => {
                  const groupRows = visibleAggregated.filter((row) => row.group === group);
                  if (groupRows.length === 0) return null;
                  return (
                    <div key={group}>
                      <AggregateGroup>{t(`deckHub.group.${group}`)}</AggregateGroup>
                      <Rows>
                        {groupRows.map((row) => {
                          const card = CARDS_BY_ID.get(row.id);
                          const copiesText = Object.entries(row.copies)
                            .map(([count, listsWithCount]) =>
                              t("deckHub.copiesLine", {
                                count: Number(count),
                                listsPhrase: t("deckHub.listsLine", { count: listsWithCount }),
                              })
                            )
                            .join(" · ");
                          return (
                            <AggregateRow key={row.id}>
                              <AggregateIcon aria-hidden="true">
                                <DeckArt src={card?.image} size={3.6} />
                              </AggregateIcon>
                              <AggregateName>{card?.name ?? row.id}</AggregateName>
                              <AggregateFigure>
                                {t("deckHub.inclusionLine", {
                                  inclusions: row.inclusions,
                                  total: aggregateTotal,
                                  percent: row.percent.toFixed(1),
                                })}
                                {" · "}
                                {copiesText}
                              </AggregateFigure>
                            </AggregateRow>
                          );
                        })}
                      </Rows>
                    </div>
                  );
                })}
                {(foldedCount > 0 || (showAllAggregated && aggregated.some((row) => isFoldedCard(row.percent)))) && (
                  <FoldButton
                    type="button"
                    aria-expanded={showAllAggregated}
                    onClick={() => setShowAllAggregated((current) => !current)}
                  >
                    {showAllAggregated && foldedCount === 0
                      ? t("deckHub.hideRareCards")
                      : t("deckHub.showRareCards", { count: foldedCount })}
                  </FoldButton>
                )}
              </>
            )}
          </Section>
          {strongestDeck && hasMatchups && (
            <Section>
              <SectionTitle>{t("deckHub.matchupsVariant")}</SectionTitle>
              <Muted>
                {t("deckHub.matchupsVariantNote", {
                  variant: variantDisplayName(strongest?.name ?? strongestDeck.name, strongestDeck),
                })}
              </Muted>
              <Columns>
                <div>
                  <SubTitle>{t("deckHub.bestMatchups")}</SubTitle>
                  <Rows>{renderMatchups(matchups.best)}</Rows>
                </div>
                <div>
                  <SubTitle>{t("deckHub.worstMatchups")}</SubTitle>
                  <Rows>{renderMatchups(matchups.worst)}</Rows>
                </div>
              </Columns>
            </Section>
          )}
          <Section>
            <SectionTitle>{t("deckHub.similarDecks")}</SectionTitle>
            {decks === null ? (
              status === "error" ? (
                <Muted>{t("deckHub.unavailable", { window: t(`window.${metaWindowForHub}`) })}</Muted>
              ) : null
            ) : similar.length === 0 ? (
              <Muted>{t("deckHub.noSimilarDecks")}</Muted>
            ) : (
              <Rows>
                {similar.map(({ deck, shared }) => (
                  <li key={deck.name}>
                    <DeckRow to={deckHref(deck.id)}>
                      <DeckArt src={deck.iconPrimary?.image} size={4.4} />
                      <DeckRowBody>
                        <VariantName>{deckDisplayName(deck)}</VariantName>
                        <VariantMeta>{t("deckHub.sharedCards", { count: shared })}</VariantMeta>
                      </DeckRowBody>
                      <Chevron aria-hidden="true">→</Chevron>
                    </DeckRow>
                  </li>
                ))}
              </Rows>
            )}
          </Section>
          <Section>
            <SectionTitle>{t("deckHub.variantHistory")}</SectionTitle>
            <ArchiveEraControls>
              {account === "supporter" ? (
                <>
                  <ArchiveEraLabel htmlFor="archive-era">{t("deckHub.archiveEra")}</ArchiveEraLabel>
                  <Dropdown
                    id="archive-era"
                    value={selectedArchiveEra}
                    onChange={(event) => setArchiveEra(event.target.value)}
                  >
                    <option value="">{t("deckHub.archiveEraAll")}</option>
                    {offeredArchiveEras.map((era) => (
                      <option key={era.id} value={era.id}>
                        {era.name}
                      </option>
                    ))}
                  </Dropdown>
                  <Muted>{t("deckHub.archiveEraScope")}</Muted>
                </>
              ) : account === "loading" ? null : (
                <Muted>{t("deckHub.archiveEraLocked")}</Muted>
              )}
            </ArchiveEraControls>
            {visibleRecords.length === 0 ? (
              <Muted>{t("deckHub.archiveEraEmpty")}</Muted>
            ) : (
              <Rows>
                {newestFirst(visibleRecords).map((record) => {
                const deck = liveBySlug.get(record.variant);
                const label = variantDisplayName(record.name, deck);
                const seenText = t("deckHub.seenFrom", {
                  from: formatDate(record.firstSeen, i18n.language),
                  to: formatDate(record.lastSeen, i18n.language),
                });
                const peakLabel =
                  record.peakShare === null
                    ? null
                    : t("deckHub.peakShareValue", { value: shareText(record.peakShare) });
                const body = (
                  <>
                    <HistoryHead>
                      <strong>{label}</strong>
                      {peakLabel === null ? null : <span>{peakLabel}</span>}
                    </HistoryHead>
                    <VariantMeta>{seenText}</VariantMeta>
                  </>
                );
                return deck ? (
                  <li key={record.variant}>
                    <HistoryRow to={deckHref(record.variant)}>{body}</HistoryRow>
                  </li>
                ) : (
                  <li key={record.variant}>
                    <StaticRow>{body}</StaticRow>
                  </li>
                );
              })}
              </Rows>
            )}
          </Section>
          </>
          )}
        </>
      )}
      <Actions>
        <Action to={tierListHref}>{t("notFound.backToTierList")}</Action>
        {liveVariants.length === 0 && <Action to={deckFinderHref}>{t("notFound.browseDecks")}</Action>}
      </Actions>
      {hub && (
        <SeoContent>
          <h2>{t("hub.heading", { ns: "seo", name })}</h2>
          {overview !== null && <p>{overview}</p>}
          {liveStatus !== null && <p>{liveStatus}</p>}
          {coreSentence !== null && <p>{coreSentence}</p>}
        </SeoContent>
      )}
    </Page>
  );
};

export default HubPage;
