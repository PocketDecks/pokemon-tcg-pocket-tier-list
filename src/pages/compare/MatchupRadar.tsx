import styled from "styled-components";
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  type TooltipContentProps,
} from "recharts";
import { isPrerender } from "../../app/prerender";
import { chartChrome, type ThemeName } from "../../styles/theme-tokens";

export interface RadarPoint {
  label: string;
  opponent: string;
  a: number;
  b: number;
  aGames: number;
  bGames: number;
  share: string | null;
}

export interface RadarColors {
  theme: ThemeName;
  first: string;
  second: string;
}

const ChartFrame = styled.div`
  width: 100%;
  height: 34rem;
  font-size: 1.2rem;

  @media (max-width: 900px) {
    height: 30rem;
  }
`;

const TooltipCard = styled.div`
  min-width: 22rem;
  padding: 1.2rem 1.4rem;
  border-radius: 1rem;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  box-shadow: 0 0.8rem 2.4rem var(--shadow-strong);
  font-size: 1.3rem;
  color: var(--main);
`;

const TooltipTitle = styled.p`
  margin-bottom: 0.6rem;
  font-weight: 600;
`;

const TooltipRow = styled.div<{ $color: string }>`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1.6rem;
  color: var(--white-82);

  & > strong {
    color: ${(props) => props.$color};
    font-variant-numeric: tabular-nums;
  }
`;

const TooltipMeta = styled.p`
  margin-top: 0.6rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
`;

interface Props {
  points: RadarPoint[];
  nameA: string;
  nameB: string;
  colors: RadarColors;
  shareLabel: string;
  gamesLabel: (count: number) => string;
  // The word between the two deck names in the accessible name; the parent
  // supplies the translated form.
  vsLabel?: string;
}

const MatchupRadar = ({ points, nameA, nameB, colors, shareLabel, gamesLabel, vsLabel = "vs" }: Props) => {
  const chrome = chartChrome[colors.theme];
  const { first, second } = colors;

  const renderTooltip = ({ active, payload }: TooltipContentProps) => {
    const point = payload?.[0]?.payload as RadarPoint | undefined;
    if (!active || point === undefined) return null;
    return (
      <TooltipCard>
        <TooltipTitle>{point.opponent}</TooltipTitle>
        <TooltipRow $color={first}>
          <span>{nameA}</span>
          <strong>{`${point.a}%`}</strong>
        </TooltipRow>
        <TooltipRow $color={second}>
          <span>{nameB}</span>
          <strong>{`${point.b}%`}</strong>
        </TooltipRow>
        <TooltipMeta>
          {`${gamesLabel(point.aGames)} / ${gamesLabel(point.bGames)}`}
          {point.share === null ? "" : ` · ${shareLabel} ${point.share}`}
        </TooltipMeta>
      </TooltipCard>
    );
  };

  return (
    <ChartFrame role="img" aria-label={`${nameA} ${vsLabel} ${nameB}`}>
      {isPrerender ? null : (
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={points} outerRadius="62%" margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
            <PolarGrid stroke={chrome.grid} />
            <PolarAngleAxis dataKey="label" tick={{ fill: chrome.tick, fontSize: 11 }} />
            <PolarRadiusAxis
              angle={90}
              domain={[0, 100]}
              ticks={[50]}
              tick={{ fill: chrome.tick, fontSize: 12 }}
              axisLine={false}
              tickFormatter={(value: number) => `${value}%`}
            />
            <Radar
              name={nameA}
              dataKey="a"
              stroke={first}
              fill={first}
              fillOpacity={0.24}
              strokeWidth={2.5}
              isAnimationActive={false}
            />
            <Radar
              name={nameB}
              dataKey="b"
              stroke={second}
              fill={second}
              fillOpacity={0.18}
              strokeWidth={2.5}
              isAnimationActive={false}
            />
            <Tooltip content={renderTooltip} cursor={{ stroke: chrome.cursor }} />
          </RadarChart>
        </ResponsiveContainer>
      )}
    </ChartFrame>
  );
};

export default MatchupRadar;
