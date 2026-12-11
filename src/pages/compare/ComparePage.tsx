import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useDecks, useMatchups } from "../../app/use-decks";
import { rankedDecks, sortRanked } from "../../app/ranked-deck";
import { compareDeckCards, headToHead, overallWinRate, type ComparedCard } from "../../app/compare-decks";
import { deckDisplayName } from "../../app/deck-display";
import useDeckTiers, { tierForDeck } from "../../app/use-deck-tiers";
import { useMarkContentReady } from "../../ads/ContentReadyContext";
import { resolveDeckDetail, rawDeckId, type ResolvedDeck } from "../../app/deck-resolution";
import useWindowSearchParam from "../../app/use-window-search-param";
import DeckArt from "../../components/DeckArt";
import Dropdown from "../../components/Dropdown";
import SeoContent from "../../components/SeoContent";
import {
  ArtPair,
  CompareHeading,
  CompareHint,
  ComparePageBody,
  DeckPanel,
  DeckPanelBody,
  DeckPanelLink,
  DeckPanelName,
  DeckPanelTier,
  DeckPanels,
  DiffColumn,
  DiffColumnTitle,
  DiffColumns,
  DiffCount,
  DiffList,
  EmptyNote,
  HeadToHeadLines,
  HeadToHeadMissing,
  PickerCell,
  PickerRow,
  Section,
  SectionHeading,
  StatsTable,
  SwapButton,
} from "./compare-page.styles";

const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;

const winRate = (value: number): string => `${Math.round(value * 100)}%`;

const ComparePage = () => {
  const { t } = useTranslation();
  const decksState = useDecks();
  const { matchupsByName, loading: matchupsLoading, error: matchupsError } = useMatchups();
  const tiers = useDeckTiers(decksState.decks);
  const [params, setParams] = useSearchParams();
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

  const headToHeadStatus = matchupsError ? "error" : matchupsLoading ? "loading" : "ready";
  const ready =
    decksState.status === "ready" &&
    deckA !== null &&
    deckB !== null &&
    headToHeadStatus === "ready";
  const settled =
    decksState.status === "error" ||
    (decksState.status === "ready" && !matchupsLoading);
  useMarkContentReady(ready, settled);

  const comparison = useMemo(
    () => (deckA && deckB ? compareDeckCards(deckA.bestList.cards, deckB.bestList.cards) : null),
    [deckA, deckB]
  );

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
  const shareA = decksState.metaShareBySlug?.[deckA.id]?.share;
  const shareB = decksState.metaShareBySlug?.[deckB.id]?.share;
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

  const h2hLine = (from: string, to: string, sample: { winRate: number; games: number } | null) =>
    sample === null
      ? null
      : t("compare.headToHeadLine", {
          from,
          to,
          rate: winRate(sample.winRate),
          games: sample.games,
        });

  const diffRow = (entry: ComparedCard, counts: string) => (
    <li key={entry.card.id}>
      <DiffCount>{counts}×</DiffCount>
      {entry.card.name}
    </li>
  );

  const headToHeadLines = [h2hLine(nameA, nameB, aBeatsB), h2hLine(nameB, nameA, bBeatsA)].filter(
    (line): line is string => line !== null
  );

  const headToHeadBody = matchupsError ? (
    <HeadToHeadMissing>{t("compare.matchupsUnavailable")}</HeadToHeadMissing>
  ) : matchupsLoading ? (
    <HeadToHeadMissing role="status">{t("compare.matchupsLoading")}</HeadToHeadMissing>
  ) : headToHeadLines.length === 0 ? (
    <HeadToHeadMissing>{t("compare.noGames")}</HeadToHeadMissing>
  ) : (
    <HeadToHeadLines>
      {headToHeadLines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </HeadToHeadLines>
  );

  return (
    <>
      <ComparePageBody>
        <div>
          <CompareHeading>{t("compare.heading")}</CompareHeading>
          <CompareHint>{t("compare.hint")}</CompareHint>
        </div>

        <PickerRow>
          <PickerCell>
            {t("compare.deckA")}
            <Dropdown
              aria-label={t("compare.deckA")}
              value={deckA.id}
              onChange={(event) => selectDeck("a", event.target.value)}
            >
              {options}
            </Dropdown>
          </PickerCell>
          <SwapButton type="button" onClick={swapDecks}>
            {t("compare.swap")}
          </SwapButton>
          <PickerCell>
            {t("compare.deckB")}
            <Dropdown
              aria-label={t("compare.deckB")}
              value={deckB.id}
              onChange={(event) => selectDeck("b", event.target.value)}
            >
              {options}
            </Dropdown>
          </PickerCell>
        </PickerRow>

        <DeckPanels>
          <DeckPanel>
            <ArtPair>
              {deckA.iconPrimary && <DeckArt src={deckA.iconPrimary.image} size={7.2} />}
              {deckA.iconSecondary && <DeckArt src={deckA.iconSecondary.image} size={7.2} />}
            </ArtPair>
            <DeckPanelBody>
              {tierA && <DeckPanelTier $color={tierA.color}>{tierA.label}</DeckPanelTier>}
              <DeckPanelName>{nameA}</DeckPanelName>
              <DeckPanelLink to={`/deck/${deckA.id}`}>{t("compare.openDeck")}</DeckPanelLink>
            </DeckPanelBody>
          </DeckPanel>
          <DeckPanel>
            <ArtPair>
              {deckB.iconPrimary && <DeckArt src={deckB.iconPrimary.image} size={7.2} />}
              {deckB.iconSecondary && <DeckArt src={deckB.iconSecondary.image} size={7.2} />}
            </ArtPair>
            <DeckPanelBody>
              {tierB && <DeckPanelTier $color={tierB.color}>{tierB.label}</DeckPanelTier>}
              <DeckPanelName>{nameB}</DeckPanelName>
              <DeckPanelLink to={`/deck/${deckB.id}`}>{t("compare.openDeck")}</DeckPanelLink>
            </DeckPanelBody>
          </DeckPanel>
        </DeckPanels>

        <Section aria-busy={matchupsLoading}>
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
        </Section>

        <Section data-compare-head-to-head={headToHeadStatus}>
          <SectionHeading>{t("compare.headToHead")}</SectionHeading>
          {headToHeadBody}
        </Section>

        {comparison && (
          <Section>
            <SectionHeading>{t("compare.cardsHeading")}</SectionHeading>
            <DiffColumns>
              <DiffColumn>
                <DiffColumnTitle>{t("compare.onlyIn", { deck: nameA })}</DiffColumnTitle>
                <DiffList>
                  {comparison.onlyA.length === 0 ? (
                    <li>{t("compare.noCards")}</li>
                  ) : (
                    comparison.onlyA.map((entry) => diffRow(entry, `${entry.countA}`))
                  )}
                </DiffList>
              </DiffColumn>
              <DiffColumn>
                <DiffColumnTitle>{t("compare.onlyIn", { deck: nameB })}</DiffColumnTitle>
                <DiffList>
                  {comparison.onlyB.length === 0 ? (
                    <li>{t("compare.noCards")}</li>
                  ) : (
                    comparison.onlyB.map((entry) => diffRow(entry, `${entry.countB}`))
                  )}
                </DiffList>
              </DiffColumn>
              <DiffColumn>
                <DiffColumnTitle>{t("compare.shared")}</DiffColumnTitle>
                <DiffList>
                  {comparison.shared.length === 0 ? (
                    <li>{t("compare.noCards")}</li>
                  ) : (
                    comparison.shared.map((entry) => diffRow(entry, `${entry.countA} / ${entry.countB}`))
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
