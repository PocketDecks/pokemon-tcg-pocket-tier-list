import styled from "styled-components";
import { Link, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useMarkContentReady } from "../../ads/ContentReadyContext";
import { archiveForHub } from "../../app/deck-archive";
import { rawDeckId, resolveDeckDetail } from "../../app/deck-resolution";
import { LocaleLink, useLocaleHref } from "../../app/locale-link";
import useDeckHref from "../../app/use-deck-href";
import { hubDisplayName, hubSeenRange } from "../../app/deck-archetype";
import { deckDisplayName, variantDisplayName } from "../../app/deck-display";
import { useDecks, useMatchups } from "../../app/use-decks";
import { dateLocale } from "../../app/format-rankings-date";
import { comparePowerDescending } from "../../app/ranked-deck";
import { useHubFile } from "../../app/use-hub-file";
import { CARDS_BY_ID } from "../../app/cards-api";
import { matrixColourFor, matrixInk } from "../../app/matrix-colour";
import { useTheme } from "../../app/use-theme";
import { matrixScale } from "../../styles/theme-tokens";
import { MIN_MATCHUP_GAMES } from "../../app/config";
import { newestCoveredExpansion } from "../../app/expansion-feed.mjs";
import { ALL_EXPANSIONS } from "../../app/constants";
import {
  cardThumbHeight,
  cardThumbSrcSet,
  cardThumbUrl,
  onDeckThumbError,
} from "../../app/deck-thumb";
import DeckArt from "../../components/DeckArt";
import SeoContent from "../../components/SeoContent";
import DeckHubHeadTags, { type HubHeadStatus } from "./DeckHubHeadTags";
import NotFoundPage from "../not-found/NotFoundPage";
import {
  coreCardsOf,
  hubPeak,
  mostIncluded,
  newestFirst,
  pickMatchups,
  similarDecks,
} from "./hub-content";

const THUMB_WIDTH = 240;

const Page = styled.div`
  width: 100%;
  max-width: 100rem;
  margin: 0 auto;
  padding: 4rem 2.4rem 8rem;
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
  display: block;
  padding: 1.8rem 0;
  border-bottom: 1px solid var(--line);
  color: inherit;
  text-decoration: none;

  &:hover strong {
    color: var(--main);
  }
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

const CoreGrid = styled.ul`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.8rem 1.4rem;
  max-width: 76rem;
  margin: 0;
  padding: 0;
  list-style: none;

  @media (min-width: 600px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  @media (min-width: 900px) {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
`;

const CoreItem = styled.li`
  display: grid;
  gap: 0.6rem;
  container-type: inline-size;
`;

const CoreFrame = styled.div`
  position: relative;
  border-radius: 0.5rem;
  overflow: hidden;
`;

const CoreImage = styled.img`
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 63 / 88;
`;

const CoreCount = styled.span`
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.8em;
  height: 1.8em;
  padding: 0 0.4em;
  border-radius: 0.4rem;
  background: var(--bg);
  color: var(--main);
  font-size: 1.1rem;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  box-shadow: 0 0 0 1px var(--line-strong);
`;

const CoreName = styled.span`
  min-height: 3.6rem;
  color: var(--text-muted);
  font-size: 1.3rem;
  line-height: 1.35;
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

const Actions = styled.nav`
  display: flex;
  flex-wrap: wrap;
  gap: 1.2rem;
  margin-top: 3rem;
`;

const Action = styled(Link)`
  color: var(--main);
  font-weight: 600;
`;

const formatDate = (date: string, language: string) =>
  new Intl.DateTimeFormat(dateLocale(language), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

const percent = (value: number) => (value * 100).toFixed(1);

const shareText = (value: number) => (value > 0 && value < 0.0005 ? "<0.1" : percent(value));

const HubPage = () => {
  const { deckId: hubSlug } = useParams();
  const { status, decks, rawDecks, currentDeckIds, metaShareBySlug } = useDecks();
  const { matchupsByName, loading: matchupsLoading } = useMatchups();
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
    .sort((a, b) =>
      comparePowerDescending(
        liveBySlug.get(a.variant) ?? currentById.get(a.variant)!,
        liveBySlug.get(b.variant) ?? currentById.get(b.variant)!
      )
    );
  const latest = newestCoveredExpansion(ALL_EXPANSIONS, decks);
  const contentReady =
    variants.length === 0 || (hub !== undefined && !matchupsLoading);
  useMarkContentReady(status !== "loading" && contentReady);

  if (!hubSlug || variants.length === 0) return <NotFoundPage />;

  const name = hubDisplayName(variants);
  const seen = hubSeenRange(variants);
  const headStatus: HubHeadStatus =
    decks === null ? "unknown" : liveVariants.length > 0 ? "live" : "retired";
  const records = hub?.variants ?? [];
  const recordSeen = hubSeenRange(records.length > 0 ? records : variants);
  const strongest = liveVariants[0];
  const strongestDeck = strongest
    ? liveBySlug.get(strongest.variant) ?? currentById.get(strongest.variant)
    : undefined;
  const strongestShare = strongest ? metaShareBySlug?.[strongest.variant]?.share : undefined;
  const coreRecord = strongest
    ? records.find((record) => record.variant === strongest.variant)
    : newestFirst(records).find((record) => record.cards.length > 0);
  const coreCards = coreCardsOf(coreRecord?.cards ?? []);
  const namedCore = coreCards.flatMap((card) => {
    const entry = CARDS_BY_ID.get(card.id);
    return entry ? [{ ...card, name: entry.name, image: entry.image }] : [];
  });
  const coreIds = new Set(coreCards.map((card) => card.id));
  const matchups = strongestDeck
    ? pickMatchups(matchupsByName?.[strongestDeck.name], strongestDeck.name, liveNames, MIN_MATCHUP_GAMES, 3)
    : { best: [], worst: [] };
  const hasMatchups = matchups.best.length + matchups.worst.length > 0;
  const similar = similarDecks(decks ?? [], coreIds, hubSlug, 3);
  const peak = hubPeak(records);
  const topCards = mostIncluded(namedCore, 3).map((card) => card.name);
  const expansionName = latest?.name ?? t("deckHub.expansionFallback");
  const liveStatus = decks === null
    ? null
    : strongestDeck
    ? strongestShare === undefined
      ? t("hub.liveStatusNoShare", {
          ns: "seo",
          winRate: percent(strongestDeck.expectedWinRate),
        })
      : t("hub.liveStatus", {
          ns: "seo",
          winRate: percent(strongestDeck.expectedWinRate),
          metaShare: shareText(strongestShare),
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

  // Both figures belong to the power leader, which the variant list shows
  // first, so the labels name that variant rather than a hub-wide maximum.
  const stats: { label: string; value: string; note?: string }[] = [];
  if (strongestDeck) {
    stats.push({
      label: t("deckHub.statWinRate"),
      value: `${percent(strongestDeck.expectedWinRate)}%`,
    });
  }
  if (strongestShare !== undefined) {
    stats.push({ label: t("deckHub.statMetaShare"), value: `${shareText(strongestShare)}%` });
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
        <Title>{t("deckHub.title", { name })}</Title>
        {status === "loading" ? null : decks === null ? (
          <Summary>{t("deckHub.unavailable")}</Summary>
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
            const deck = liveBySlug.get(entry.variant) ?? currentById.get(entry.variant);
            const share = metaShareBySlug?.[entry.variant]?.share;
            return (
              <Variant key={entry.variant} to={deckHref(entry.variant)}>
                <VariantName>{variantDisplayName(entry.name, deck)}</VariantName>
                <VariantMeta>
                  {[
                    deck ? t("deckHub.expectedWinRate", { ns: "seo", value: (deck.expectedWinRate * 100).toFixed(1) }) : null,
                    share === undefined ? null : t("deckHub.metaShare", { value: shareText(share) }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </VariantMeta>
              </Variant>
            );
          })}
        </List>
      )}
      {hub && (
        <>
          <Section>
            <SectionTitle>{t("deckHub.coreCards")}</SectionTitle>
            {namedCore.length === 0 ? (
              <Muted>{t("deckHub.noCoreCards")}</Muted>
            ) : (
              <CoreGrid>
                {namedCore.map((card, index) => (
                  <CoreItem key={card.id}>
                    <CoreFrame>
                      <CoreImage
                        src={cardThumbUrl(card.id, THUMB_WIDTH)}
                        srcSet={cardThumbSrcSet(card.id)}
                        sizes="(max-width: 600px) calc((100vw - 7.2rem) / 3), (max-width: 900px) calc((100vw - 9rem) / 4), min(126px, calc((100vw - 12rem) / 6))"
                        width={THUMB_WIDTH}
                        height={cardThumbHeight(THUMB_WIDTH)}
                        alt={card.name}
                        loading={index < 4 ? undefined : "lazy"}
                        onError={onDeckThumbError(card.image)}
                      />
                      <CoreCount>{card.count}</CoreCount>
                    </CoreFrame>
                    <CoreName>{card.name}</CoreName>
                  </CoreItem>
                ))}
              </CoreGrid>
            )}
          </Section>
          {strongestDeck && hasMatchups && (
            <Section>
              <SectionTitle>{t("deckHub.matchups")}</SectionTitle>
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
            {similar.length === 0 ? (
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
            <Rows>
              {newestFirst(records).map((record) => {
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
          </Section>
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
