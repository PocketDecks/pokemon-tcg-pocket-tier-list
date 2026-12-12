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
import { useTheme } from "../../app/use-theme";
import { chartChrome, chartSeries } from "../../styles/theme-tokens";

export interface RadarPoint {
  label: string;
  opponent: string;
  a: number;
  b: number;
  aGames: number;
  bGames: number;
  share: string | null;
}

const LegendRow = styled.ul`
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 2rem;
  list-style: none;
  font-size: 1.3rem;
  color: var(--text-muted);
`;

const LegendItem = styled.li`
  display: inline-flex;
  align-items: center;
  gap: 0.8rem;
`;

const Swatch = styled.span<{ $color: string }>`
  width: 1.6rem;
  height: 0.4rem;
  border-radius: 0.2rem;
  background: ${(props) => props.$color};
`;

const KeyList = styled.ol`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.4rem 2rem;
  margin: 1.2rem 0 0;
  padding: 0;
  list-style: none;
  font-size: 1.4rem;
  color: var(--white-82);

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const KeyItem = styled.li`
  display: grid;
  grid-template-columns: 1.8rem minmax(0, 1fr) auto;
  align-items: baseline;
  gap: 0.8rem;
`;

const KeyNumber = styled.span`
  color: var(--text-subtle);
  font-variant-numeric: tabular-nums;
`;

const KeyName = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const KeyShare = styled.span`
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
`;

const ChartFrame = styled.div`
  width: 100%;
  height: 38rem;
  font-size: 1.2rem;

  @media (max-width: 900px) {
    height: 32rem;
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
  shareLabel: string;
  gamesLabel: (count: number) => string;
}

const MatchupRadar = ({ points, nameA, nameB, shareLabel, gamesLabel }: Props) => {
  const { theme } = useTheme();
  const chrome = chartChrome[theme];
  const [first, second] = chartSeries[theme];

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
    <div>
      <LegendRow>
        <LegendItem>
          <Swatch $color={first} />
          {nameA}
        </LegendItem>
        <LegendItem>
          <Swatch $color={second} />
          {nameB}
        </LegendItem>
      </LegendRow>
      <ChartFrame role="img" aria-label={`${nameA} vs ${nameB}`}>
        {isPrerender ? null : (
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={points} outerRadius="56%" margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
              <PolarGrid stroke={chrome.grid} />
              <PolarAngleAxis dataKey="label" tick={{ fill: chrome.tick, fontSize: 11 }} />
              <PolarRadiusAxis
                angle={90}
                domain={[0, 100]}
                ticks={[50, 100]}
                tick={{ fill: chrome.tick, fontSize: 11 }}
                axisLine={false}
                tickFormatter={(value: number) => `${value}%`}
              />
            <Radar
              name={nameA}
              dataKey="a"
              stroke={first}
              fill={first}
              fillOpacity={0.22}
              strokeWidth={2}
              isAnimationActive={false}
            />
            <Radar
              name={nameB}
              dataKey="b"
              stroke={second}
              fill={second}
              fillOpacity={0.16}
              strokeWidth={2}
              isAnimationActive={false}
            />
            <Tooltip content={renderTooltip} cursor={{ stroke: chrome.cursor }} />
          </RadarChart>
        </ResponsiveContainer>
      )}
      </ChartFrame>
      <KeyList>
        {points.map((point) => (
          <KeyItem key={point.label}>
            <KeyNumber>{point.label}</KeyNumber>
            <KeyName title={point.opponent}>{point.opponent}</KeyName>
            <KeyShare>{point.share ?? "n/a"}</KeyShare>
          </KeyItem>
        ))}
      </KeyList>
    </div>
  );
};

export default MatchupRadar;
