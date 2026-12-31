import { useMemo } from "react";
import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useDecks, useMatchups } from "../../app/use-decks";
import { rankedDecks, sortRanked } from "../../app/ranked-deck";
import {
  compareDeckCards,
  compareMatchupProfiles,
  headToHead,
  overallWinRate,
} from "../../app/compare-decks";
import type { ComparedCard, WinRateSample } from "../../app/compare-decks";
import { deckDisplayName } from "../../app/deck-display";
import { deckHref } from "../../app/deck-window-link";
import { useMetaWindow } from "../../app/use-meta-window";
import { queryClient } from "../../app/query-client";
import { decksKey } from "../../app/query-keys";
import { cardThumbHeight, cardThumbSrcSet, cardThumbUrl, onDeckThumbError } from "../../app/deck-thumb";
import { matrixColourFor, matrixInk } from "../../app/matrix-colour";
import useDeckTiers, { tierForDeck } from "../../app/use-deck-tiers";
import { useTheme } from "../../app/use-theme";
import { useMarkContentReady } from "../../ads/ContentReadyContext";
import { resolveDeckDetail, rawDeckId } from "../../app/deck-resolution";
import type { ResolvedDeck } from "../../app/deck-resolution";
import useWindowSearchParam from "../../app/use-window-search-param";
import useIsPremium from "../../app/use-is-premium";
import { premiumWindowsForSlug } from "../../app/premium-deck-slugs";
import { chartSeries, matrixScale } from "../../styles/theme-tokens";
import MatchupSection from "./MatchupSection";
import DeckArt from "../../components/DeckArt";
import Dropdown from "../../components/Dropdown";
import SeoContent from "../../components/SeoContent";
import {
  ArtPair,
  CardRow,
  CardThumb,
  CompareHeading,
  CompareHint,
  ComparePageBody,
  CountBadge,
  DeckBar,
  DeckSlot,
  DiffColumn,
  DiffColumnTitle,
  DiffColumns,
  DiffList,
  EmptyNote,
  H2HName,
  H2HRow,
  H2HSide,
  Notice,
  PageHead,
  RateChip,
  RateGames,
  RetryButton,
  Section,
  SectionHead,
  SlotBody,
  SlotLabel,
  SlotLink,
  SlotMeta,
  SlotName,
  SlotSelect,
  SlotTop,
  StatsTable,
  SwapButton,
  TableFrame,
  TierChip,
  VisuallyHidden,
  VsLabel,
} from "./compare-page.styles";

const THUMB_WIDTH = 120;

const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;

const winRate = (value: number): string => `${Math.round(value * 100)}%`;

interface DeckPanelProps {
  deck: ResolvedDeck;
  name: string;
  tier: ReturnType<typeof tierForDeck>;
  label: string;
  controlId: string;
  options: ReactNode;
  href: string;
  onChange: (id: string) => void;
}

const DeckPanel = ({ deck, name, tier, label, controlId, options, href, onChange }: DeckPanelProps) => {
  const { t } = useTranslation();
  return (
    <DeckSlot>
      <SlotTop>
        <ArtPair>
          {deck.iconPrimary && <DeckArt src={deck.iconPrimary.image} size={8} />}
          {deck.iconSecondary && <DeckArt src={deck.iconSecondary.image} size={8} />}
        </ArtPair>
        <SlotBody>
          <SlotName>{name}</SlotName>
          <SlotMeta>
            {tier && <TierChip $color={tier.color}>{tier.label}</TierChip>}
            <SlotLink to={href}>{t("compare.openDeck")}</SlotLink>
          </SlotMeta>
        </SlotBody>
      </SlotTop>
      <SlotSelect>
        <SlotLabel htmlFor={controlId}>{label}</SlotLabel>
        <Dropdown id={controlId} value={deck.id} onChange={(event) => onChange(event.target.value)}>
          {options}
        </Dropdown>
      </SlotSelect>
    </DeckSlot>
  );
};

const diffRow = (entry: ComparedCard, counts: string) => (
  <CardRow key={entry.card.id}>
    <CardThumb
      src={cardThumbUrl(entry.card.id, THUMB_WIDTH)}
      srcSet={cardThumbSrcSet(entry.card.id)}
      sizes="24px"
      width={THUMB_WIDTH}
      height={cardThumbHeight(THUMB_WIDTH)}
      alt=""
      loading="lazy"
      onError={onDeckThumbError(entry.card.image)}
    />
    <CountBadge>{counts}</CountBadge>
    <span>{entry.card.name}</span>
  </CardRow>
);

const ComparePage = () => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const scale = matrixScale[theme];
  const series = chartSeries[theme];
  const cellColour = matrixColourFor(scale);
  const decksState = useDecks();
  const { matchupsByName, loading: matchupsLoading, error: matchupsError } = useMatchups();
  const tiers = useDeckTiers(decksState.decks);
  const [params, setParams] = useSearchParams();
  const { window } = useMetaWindow();
  useWindowSearchParam();

  const ranked = useMemo(() => rankedDecks(decksState.decks ?? []), [decksState.decks]);
  const rankedById = useMemo(() => new Map(ranked.map((deck) => [deck.id, deck])), [ranked]);
  const rawRankedIds = useMemo(
    () => sortRanked(rankedDecks(decksState.rawDecks ?? [])).map(rawDeckId),
    [decksState.rawDecks]
  );
  const rankById = useMemo(
    () => new Map(rawRankedIds.map((id, index) => [id, index + 1])),
    [rawRankedIds]
  );

  const requestedA = params.get("a");
  const requestedB = params.get("b");

  const isPremium = useIsPremium();
  const { deckA, deckB } = useMemo(() => {
    const raw = decksState.rawDecks ?? [];
    const resolve = (id: string | null, other: ResolvedDeck | null): ResolvedDeck | null => {
      if (id === null || id === other?.id) return null;
      const listed = rankedById.get(id);
      if (listed) return listed;
      if (premiumWindowsForSlug(id).length > 0 && isPremium !== true) return null;
      const resolved = resolveDeckDetail(raw, id, {})?.deck;
      return resolved && resolved.powerScore !== null ? resolved : null;
    };
    const fallback = (other: ResolvedDeck | null): ResolvedDeck | null => {
      const listed = ranked.find((deck) => deck.id !== other?.id);
      if (listed) return listed;
      for (const id of rawRankedIds) {
        if (id === other?.id) continue;
        if (premiumWindowsForSlug(id).length > 0 && isPremium !== true) continue;
        const resolved = resolveDeckDetail(raw, id, {})?.deck;
        if (resolved) return resolved;
      }
      return null;
    };
    const explicitA = resolve(requestedA, null);
    const explicitB = resolve(requestedB, explicitA);
    const first = explicitA ?? fallback(explicitB);
    const second = explicitB ?? fallback(first);
    return { deckA: first, deckB: second };
  }, [requestedA, requestedB, ranked, rankedById, rawRankedIds, decksState.rawDecks, isPremium]);

  const comparison = useMemo(
    () => (deckA && deckB ? compareDeckCards(deckA.bestList.cards, deckB.bestList.cards) : null),
    [deckA, deckB]
  );

  const opponentShares = useMemo(() => {
    const shares = decksState.metaShareBySlug;
    if (!shares) return null;
    const own = new Set([
      deckA?.id,
      deckB?.id,
      deckA?.name,
      deckB?.name,
    ]);
    return Object.fromEntries(Object.entries(shares).filter(([key]) => !own.has(key)));
  }, [decksState.metaShareBySlug, deckA, deckB]);

  const matchupRows = useMemo(
    () =>
      deckA && deckB
        ? compareMatchupProfiles(matchupsByName, deckA.name, deckB.name, opponentShares)
        : [],
    [deckA, deckB, matchupsByName, opponentShares]
  );

  const profileSamples = matchupRows.reduce(
    (count, row) => (row.a !== null || row.b !== null ? count + 1 : count),
    0
  );
  const mutual =
    deckA && deckB
      ? (headToHead(matchupsByName, deckA.name, deckB.name) ??
        headToHead(matchupsByName, deckB.name, deckA.name))
      : null;
  const usableSamples = profileSamples + (mutual === null ? 0 : 1);
  const headToHeadStatus = matchupsError
    ? "error"
    : matchupsLoading
      ? "loading"
      : usableSamples > 0
        ? "ready"
        : "empty";
  const ready =
    decksState.status === "ready" &&
    deckA !== null &&
    deckB !== null &&
    headToHeadStatus === "ready";
  const insufficientDecks = decksState.status === "ready" && (deckA === null || deckB === null);
  const settled =
    decksState.status === "error" ||
    insufficientDecks ||
    (decksState.status === "ready" && !matchupsLoading);
  useMarkContentReady(ready, settled);

  const selectDeck = (side: "a" | "b", id: string) => {
    if (!deckA || !deckB) return;
    const own = side === "a" ? deckA : deckB;
    const other = side === "a" ? deckB : deckA;
    const otherId = other.id === id ? own.id : other.id;
    const next = new URLSearchParams(params);
    next.set("a", side === "a" ? id : otherId);
    next.set("b", side === "b" ? id : otherId);
    setParams(next, { replace: true });
  };

  const swapDecks = () => {
    if (!deckA || !deckB) return;
    const next = new URLSearchParams(params);
    next.set("a", deckB.id);
    next.set("b", deckA.id);
    setParams(next, { replace: true });
  };

  if (decksState.status === "error") {
    return (
      <ComparePageBody>
        <CompareHeading>{t("compare.heading")}</CompareHeading>
        <EmptyNote role="alert">{t("common.loadError", { message: decksState.error.message })}</EmptyNote>
        <RetryButton
          type="button"
          onClick={() => {
            void queryClient.refetchQueries({ queryKey: decksKey(window) });
          }}
        >
          {t("loadError.retry")}
        </RetryButton>
      </ComparePageBody>
    );
  }

  if (decksState.status === "loading") {
    return (
      <ComparePageBody>
        <CompareHeading>{t("compare.heading")}</CompareHeading>
        <EmptyNote role="status">{t("common.loading")}</EmptyNote>
      </ComparePageBody>
    );
  }

  if (!deckA || !deckB) {
    return (
      <ComparePageBody>
        <CompareHeading>{t("compare.heading")}</CompareHeading>
        <EmptyNote>{t("compare.needTwo")}</EmptyNote>
      </ComparePageBody>
    );
  }

  const optionDecks: ResolvedDeck[] = [...ranked];
  for (const deck of [deckA, deckB]) {
    if (!optionDecks.some((candidate) => candidate.id === deck.id)) optionDecks.push(deck);
  }
  const options = optionDecks.map((deck) => (
    <option key={deck.id} value={deck.id}>
      {deckDisplayName(deck)}
    </option>
  ));

  const nameA = deckDisplayName(deckA);
  const nameB = deckDisplayName(deckB);
  const tierA = tierForDeck(tiers, deckA.id);
  const tierB = tierForDeck(tiers, deckB.id);
  const shareA = decksState.metaShareBySlug?.[deckA.name]?.share ?? decksState.metaShareBySlug?.[deckA.id]?.share;
  const shareB = decksState.metaShareBySlug?.[deckB.name]?.share ?? decksState.metaShareBySlug?.[deckB.id]?.share;
  const overallA = overallWinRate(matchupsByName, deckA.name);
  const overallB = overallWinRate(matchupsByName, deckB.name);
  const aBeatsB = headToHead(matchupsByName, deckA.name, deckB.name);
  const bBeatsA = headToHead(matchupsByName, deckB.name, deckA.name);
  const notAvailable = t("compare.notAvailable");

  const rows: { key: string; label: string; a: string; b: string }[] = [
    {
      key: "rank",
      label: t("compare.rank"),
      a: rankById.has(deckA.id) ? `${rankById.get(deckA.id)}` : notAvailable,
      b: rankById.has(deckB.id) ? `${rankById.get(deckB.id)}` : notAvailable,
    },
    {
      key: "power",
      label: t("compare.powerScore"),
      a: deckA.powerScore === null ? notAvailable : `${deckA.powerScore.toFixed(1)}`,
      b: deckB.powerScore === null ? notAvailable : `${deckB.powerScore.toFixed(1)}`,
    },
    {
      key: "share",
      label: t("compare.metaShare"),
      a: shareA === undefined ? notAvailable : percent(shareA),
      b: shareB === undefined ? notAvailable : percent(shareB),
    },
    {
      key: "winRate",
      label: t("compare.winRate"),
      a: overallA === null ? notAvailable : winRate(overallA.winRate),
      b: overallB === null ? notAvailable : winRate(overallB.winRate),
    },
  ];

  const rateChip = (sample: WinRateSample | null) => {
    if (sample === null) return <span>{notAvailable}</span>;
    const background = cellColour(sample.winRate);
    return (
      <RateChip $bg={background} $ink={matrixInk(scale, background)}>
        {winRate(sample.winRate)}
        <RateGames aria-hidden="true">({sample.games})</RateGames>
        <VisuallyHidden>{t("compare.gameCount", { count: sample.games })}</VisuallyHidden>
      </RateChip>
    );
  };

  const headToHeadBody = matchupsError ? (
    <Notice>{t("compare.matchupsUnavailable", { window: t(`window.${window}`) })}</Notice>
  ) : matchupsLoading ? (
    <Notice role="status">{t("compare.matchupsLoading")}</Notice>
  ) : aBeatsB === null && bBeatsA === null ? (
    <Notice>{t("compare.noGames")}</Notice>
  ) : (
    <H2HRow>
      <H2HSide>
        <H2HName>{nameA}</H2HName>
        {rateChip(aBeatsB)}
      </H2HSide>
      <VsLabel aria-hidden="true">{t("compare.vs")}</VsLabel>
      <H2HSide>
        {rateChip(bBeatsA)}
        <H2HName>{nameB}</H2HName>
      </H2HSide>
    </H2HRow>
  );




  return (
    <>
      <ComparePageBody>
        <PageHead>
          <CompareHeading>{t("compare.heading")}</CompareHeading>
          <CompareHint>{t("compare.hint")}</CompareHint>
        </PageHead>

        <DeckBar data-compare-pair="">
          <DeckPanel
            deck={deckA}
            name={nameA}
            tier={tierA}
            label={t("compare.deckA")}
            controlId="compare-deck-a"
            options={options}
            href={deckHref(deckA.id, window)}
            onChange={(id) => selectDeck("a", id)}
          />

          <SwapButton type="button" onClick={swapDecks}>
            {t("compare.swap")}
          </SwapButton>

          <DeckPanel
            deck={deckB}
            name={nameB}
            tier={tierB}
            label={t("compare.deckB")}
            controlId="compare-deck-b"
            options={options}
            href={deckHref(deckB.id, window)}
            onChange={(id) => selectDeck("b", id)}
          />
        </DeckBar>

        <Section aria-busy={matchupsLoading} data-compare-pair="">
          <TableFrame>
            <StatsTable>
            <caption>{t("compare.statsCaption")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("compare.statLabel")}</th>
                <th scope="col">{nameA}</th>
                <th scope="col">{nameB}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <th scope="row">{row.label}</th>
                  <td>{row.a}</td>
                  <td>{row.b}</td>
                </tr>
              ))}
            </tbody>
            </StatsTable>
          </TableFrame>
        </Section>

        <Section
          data-compare-pair=""
          data-compare-head-to-head={headToHeadStatus}
          data-compare-samples={usableSamples}
          data-compare-ranking={opponentShares === null ? "samples" : "share"}
        >
          <SectionHead>{t("compare.headToHead")}</SectionHead>
          {headToHeadBody}
        </Section>

        <Section data-compare-pair="">
          <MatchupSection
            theme={theme}
            nameA={nameA}
            nameB={nameB}
            series={[series[0], series[1]]}
            matchupRows={matchupRows}
            sharesAvailable={opponentShares !== null}
            loading={matchupsLoading}
            failed={matchupsError !== null}
          />
        </Section>

        {comparison && (
          <Section data-compare-pair="">
            <SectionHead>{t("compare.cardsHeading")}</SectionHead>
            <DiffColumns>
              <DiffColumn>
                <DiffColumnTitle>{t("compare.onlyIn", { deck: nameA })}</DiffColumnTitle>
                <DiffList>
                  {comparison.onlyA.length === 0 ? (
                    <li>{t("compare.noCards")}</li>
                  ) : (
                    comparison.onlyA.map((entry) => diffRow(entry, `${entry.countA}×`))
                  )}
                </DiffList>
              </DiffColumn>
              <DiffColumn>
                <DiffColumnTitle>{t("compare.onlyIn", { deck: nameB })}</DiffColumnTitle>
                <DiffList>
                  {comparison.onlyB.length === 0 ? (
                    <li>{t("compare.noCards")}</li>
                  ) : (
                    comparison.onlyB.map((entry) => diffRow(entry, `${entry.countB}×`))
                  )}
                </DiffList>
              </DiffColumn>
              <DiffColumn>
                <DiffColumnTitle>{t("compare.shared")}</DiffColumnTitle>
                <DiffList>
                  {comparison.shared.length === 0 ? (
                    <li>{t("compare.noCards")}</li>
                  ) : (
                    comparison.shared.map((entry) =>
                      diffRow(entry, `${entry.countA}× / ${entry.countB}×`)
                    )
                  )}
                </DiffList>
              </DiffColumn>
            </DiffColumns>
          </Section>
        )}
      </ComparePageBody>

      <SeoContent>
        <h2>{t("comparePage.heading", { ns: "seo" })}</h2>
        <p>{t("comparePage.intro", { ns: "seo" })}</p>

        <h3>{t("comparePage.statsHeading", { ns: "seo" })}</h3>
        <p>{t("comparePage.statsBody", { ns: "seo" })}</p>

        <h3>{t("comparePage.cardsHeading", { ns: "seo" })}</h3>
        <p>{t("comparePage.cardsBody", { ns: "seo" })}</p>
      </SeoContent>
    </>
  );
};

export default ComparePage;
