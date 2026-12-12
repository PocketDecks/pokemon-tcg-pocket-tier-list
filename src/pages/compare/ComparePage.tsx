import { useMemo, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useDecks, useMatchups } from "../../app/use-decks";
import { rankedDecks, sortRanked } from "../../app/ranked-deck";
import {
  compareDeckCards,
  compareMatchupProfiles,
  headToHead,
  overallWinRate,
  type ComparedCard,
  type WinRateSample,
} from "../../app/compare-decks";
import { deckDisplayName, variantDisplayName } from "../../app/deck-display";
import { deckHref } from "../../app/deck-window-link";
import { useMetaWindow } from "../../app/use-meta-window";
import { cardThumbHeight, cardThumbSrcSet, cardThumbUrl, onDeckThumbError } from "../../app/deck-thumb";
import { matrixColourFor, matrixInk } from "../../app/matrix-colour";
import useDeckTiers, { tierForDeck } from "../../app/use-deck-tiers";
import { useTheme } from "../../app/use-theme";
import { useMarkContentReady } from "../../ads/ContentReadyContext";
import { resolveDeckDetail, rawDeckId, type ResolvedDeck } from "../../app/deck-resolution";
import useWindowSearchParam from "../../app/use-window-search-param";
import { chartSeries, matrixScale } from "../../styles/theme-tokens";
import MatchupRadar, { type RadarPoint } from "./MatchupRadar";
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
  Dot,
  EmptyNote,
  H2HName,
  H2HRow,
  H2HSide,
  MatchupTable,
  Notice,
  PageHead,
  ProfileHint,
  RateChip,
  RateGames,
  RowIndex,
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

  const { deckA, deckB } = useMemo(() => {
    const raw = decksState.rawDecks ?? [];
    // A deck can sit outside `decks` when a tier-list filter or the deck quota
    // hides it, while its detail page still links here. Resolution falls back to
    // the raw pipeline data so the requested deck keeps its place.
    const resolve = (id: string | null, other: ResolvedDeck | null): ResolvedDeck | null => {
      if (id === null || id === other?.id) return null;
      const listed = rankedById.get(id);
      if (listed) return listed;
      return resolveDeckDetail(raw, id, {})?.deck ?? null;
    };
    const fallback = (other: ResolvedDeck | null): ResolvedDeck | null => {
      const listed = ranked.find((deck) => deck.id !== other?.id);
      if (listed) return listed;
      for (const id of rawRankedIds) {
        if (id === other?.id) continue;
        const resolved = resolveDeckDetail(raw, id, {})?.deck;
        if (resolved) return resolved;
      }
      return null;
    };
    // Explicit selections claim their own side first, so `?b=X` keeps X on the
    // second side instead of moving it to the first while filling defaults.
    const explicitA = resolve(requestedA, null);
    const explicitB = resolve(requestedB, explicitA);
    const first = explicitA ?? fallback(explicitB);
    const second = explicitB ?? fallback(first);
    return { deckA: first, deckB: second };
  }, [requestedA, requestedB, ranked, rankedById, rawRankedIds, decksState.rawDecks]);

  const comparison = useMemo(
    () => (deckA && deckB ? compareDeckCards(deckA.bestList.cards, deckB.bestList.cards) : null),
    [deckA, deckB]
  );

  // The share map carries the comparison's own decks too; leaving them in would
  // let a deck rank itself as an opponent with no sample behind the row.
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

  // A finished matchup request can still leave the selected decks without a
  // sample. Transport state and sample state stay apart, so an empty snapshot
  // never reports itself ready.
  const profileSamples = matchupRows.reduce(
    (count, row) => (row.a !== null || row.b !== null ? count + 1 : count),
    0
  );
  // A directed result between the two decks stands as a sample too, so a pair
  // with games but no third-opponent rows still compares.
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
  // A deck set that cannot fill both sides is terminal on its own. The matchup
  // request it can never use must not hold the route open.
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
        <EmptyNote>{t("common.loadError", { message: decksState.error.message })}</EmptyNote>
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
    <Notice>{t("compare.matchupsUnavailable")}</Notice>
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

  const matchupBody = matchupsError ? (
    <Notice>{t("compare.matchupsUnavailable")}</Notice>
  ) : matchupsLoading ? (
    <Notice role="status">{t("compare.matchupsLoading")}</Notice>
  ) : matchupRows.length === 0 ? (
    <Notice>{t("compare.noProfileGames")}</Notice>
  ) : (
    <TableFrame>
      <MatchupTable>
      <thead>
        <tr>
          <th scope="col">{t("compare.opponent")}</th>
          <th scope="col">{t("compare.metaShare")}</th>
          <th scope="col">
            <Dot $color={series[0]} aria-hidden="true" />
            {nameA}
          </th>
          <th scope="col">
            <Dot $color={series[1]} aria-hidden="true" />
            {nameB}
          </th>
        </tr>
      </thead>
      <tbody>
        {matchupRows.map((row, index) => {
          const label = variantDisplayName(row.opponent);
          return (
            <tr key={row.opponent}>
              <th scope="row" title={label}>
                <RowIndex aria-hidden="true">{index + 1}</RowIndex>
                {label}
              </th>
              <td className="share">{row.share === null ? notAvailable : percent(row.share)}</td>
              <td>{rateChip(row.a)}</td>
              <td>{rateChip(row.b)}</td>
            </tr>
          );
        })}
      </tbody>
    </MatchupTable>
    </TableFrame>
  );

  const coreName = (part: string): string =>
    part.replace(/^Mega\s+/i, "").replace(/\s+ex$/i, "").trim();

  const profileRows = matchupRows
    .map((row, index) => ({ row, index }))
    .filter((entry) => entry.row.a !== null && entry.row.b !== null);
  const displayNames = profileRows.map((entry) => variantDisplayName(entry.row.opponent).split(" / "));
  const coreCounts = new Map<string, number>();
  for (const [first] of displayNames) {
    const core = coreName(first ?? "");
    coreCounts.set(core, (coreCounts.get(core) ?? 0) + 1);
  }

  const profilePoints: RadarPoint[] = profileRows.map(({ row, index }, position) => {
    const [first, second] = displayNames[position];
    const core = coreName(first ?? "");
    const label = (coreCounts.get(core) ?? 0) > 1 && second ? `${core}/${coreName(second)}` : core;
    return {
      label: `${index + 1} ${label}`,
      opponent: variantDisplayName(row.opponent),
      a: Math.round(row.a!.winRate * 100),
      b: Math.round(row.b!.winRate * 100),
      aGames: row.a!.games,
      bGames: row.b!.games,
      share: row.share === null ? null : percent(row.share),
    };
  });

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
        >
          <SectionHead>{t("compare.headToHead")}</SectionHead>
          {headToHeadBody}
        </Section>

        <Section data-compare-pair="">
          <SectionHead>{t("compare.matchupHeading")}</SectionHead>
          {/* The hint describes the ring, so it renders only with the ring, and
              counts the table population the reader can actually see. With
              fewer than three shared samples there is no ring to describe. */}
          {profilePoints.length >= 3 && (
            <>
              <ProfileHint>{t("compare.profileHint", { count: matchupRows.length })}</ProfileHint>
              <MatchupRadar
                points={profilePoints}
                nameA={nameA}
                nameB={nameB}
                colors={{ theme, first: series[0], second: series[1] }}
                shareLabel={t("compare.metaShare")}
                gamesLabel={(count) => t("compare.gameCount", { count })}
                vsLabel={t("compare.vs")}
              />
            </>
          )}
          {matchupBody}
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
