import { lazy, Suspense } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { useMetaWindow } from "../../app/use-meta-window";
import { variantDisplayName } from "../../app/deck-display";
import { matrixColourFor, matrixInk } from "../../app/matrix-colour";
import type { MatchupComparisonRow, WinRateSample } from "../../app/compare-decks";
import { matrixScale, type ThemeName } from "../../styles/theme-tokens";
import type { RadarPoint } from "./MatchupRadar";
import {
  Dot,
  MatchupTable,
  Notice,
  ProfileHint,
  RateChip,
  RateGames,
  RowIndex,
  SectionHead,
  TableFrame,
  VisuallyHidden,
} from "./compare-page.styles";

const MatchupRadar = lazy(() => import("./MatchupRadar"));

const RadarFallback = styled.div`
  height: 52rem;

  @media (max-width: 900px) {
    height: 44rem;
  }
`;

const percentText = (value: number): string => `${(value * 100).toFixed(1)}%`;
const winRateText = (value: number): string => `${Math.round(value * 100)}%`;

const coreName = (part: string): string =>
  part.replace(/^Mega\s+/i, "").replace(/\s+ex$/i, "").trim();

export const buildProfilePoints = (rows: MatchupComparisonRow[]): RadarPoint[] => {
  const profileRows = rows
    .map((row, index) => ({ row, index }))
    .filter(
      (entry): entry is { row: MatchupComparisonRow & { a: WinRateSample; b: WinRateSample }; index: number } =>
        entry.row.a !== null && entry.row.b !== null
    );
  const displayNames = profileRows.map((entry) => variantDisplayName(entry.row.opponent).split(" / "));
  const coreCounts = new Map<string, number>();
  for (const [first] of displayNames) {
    const core = coreName(first ?? "");
    coreCounts.set(core, (coreCounts.get(core) ?? 0) + 1);
  }
  return profileRows.map(({ row, index }, position) => {
    const [first, second] = displayNames[position];
    const core = coreName(first ?? "");
    const label = (coreCounts.get(core) ?? 0) > 1 && second ? `${core}/${coreName(second)}` : core;
    return {
      label: `${index + 1} ${label}`,
      opponent: variantDisplayName(row.opponent),
      a: Math.round(row.a.winRate * 100),
      b: Math.round(row.b.winRate * 100),
      aGames: row.a.games,
      bGames: row.b.games,
      share: row.share === null ? null : percentText(row.share),
    };
  });
};

interface MatchupSectionProps {
  theme: ThemeName;
  nameA: string;
  nameB: string;
  series: readonly [string, string];
  matchupRows: MatchupComparisonRow[];
  sharesAvailable: boolean;
  loading: boolean;
  failed: boolean;
}

const MatchupSection = ({
  theme,
  nameA,
  nameB,
  series,
  matchupRows,
  sharesAvailable,
  loading,
  failed,
}: MatchupSectionProps) => {
  const { t } = useTranslation();
  const { window: metaWindow } = useMetaWindow();
  const scale = matrixScale[theme];
  const cellColour = matrixColourFor(scale);
  const notAvailable = t("compare.notAvailable");
  const profilePoints = buildProfilePoints(matchupRows);

  const rateChip = (sample: WinRateSample | null) => {
    if (sample === null) return <span>{notAvailable}</span>;
    const background = cellColour(sample.winRate);
    return (
      <RateChip $bg={background} $ink={matrixInk(scale, background)}>
        {winRateText(sample.winRate)}
        <RateGames aria-hidden="true">({sample.games})</RateGames>
        <VisuallyHidden>{t("compare.gameCount", { count: sample.games })}</VisuallyHidden>
      </RateChip>
    );
  };

  const matchupBody = failed ? (
    <Notice>{t("compare.matchupsUnavailable", { window: t(`window.${metaWindow}`) })}</Notice>
  ) : loading ? (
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
                <td className="share">{row.share === null ? notAvailable : percentText(row.share)}</td>
                <td>{rateChip(row.a)}</td>
                <td>{rateChip(row.b)}</td>
              </tr>
            );
          })}
        </tbody>
      </MatchupTable>
    </TableFrame>
  );

  return (
    <>
      <SectionHead>{t("compare.matchupHeading")}</SectionHead>
      {profilePoints.length >= 3 && (
        <>
          <ProfileHint>
            {sharesAvailable
              ? t("compare.profileHint", { count: profilePoints.length })
              : t("compare.profileHintBySamples", { count: profilePoints.length })}
          </ProfileHint>
          <Suspense fallback={<RadarFallback />}>
            <MatchupRadar
              points={profilePoints}
              nameA={nameA}
              nameB={nameB}
              colors={{ theme, first: series[0], second: series[1] }}
              shareLabel={t("compare.metaShare")}
              gamesLabel={(count) => t("compare.gameCount", { count })}
              vsLabel={t("compare.vsAccessible")}
            />
          </Suspense>
        </>
      )}
      {matchupBody}
    </>
  );
};

export default MatchupSection;
