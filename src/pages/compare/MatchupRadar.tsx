import { useEffect, useRef, useState } from "react";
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

export const RADAR_MARGIN = { top: 8, right: 24, bottom: 8, left: 24 } as const;

export const radarOuterRadius = (width: number, height: number): number => {
  const scale = width >= 700 ? 0.62 : 0.42;
  return Math.min(width - RADAR_MARGIN.left - RADAR_MARGIN.right, height - RADAR_MARGIN.top - RADAR_MARGIN.bottom) * scale;
};

export const radarReferenceRadius = (width: number, height: number): number =>
  radarOuterRadius(width, height) * 0.5;

const ChartFrame = styled.div`
  position: relative;
  width: 100%;
  height: 52rem;
  font-size: 1.2rem;

  @media (max-width: 900px) {
    height: 44rem;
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
  vsLabel?: string;
}




const MatchupRadar = ({ points, nameA, nameB, colors, shareLabel, gamesLabel, vsLabel = "vs" }: Props) => {
  const chrome = chartChrome[colors.theme];
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [frameSize, setFrameSize] = useState<{ width: number; height: number } | null>(null);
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

  useEffect(() => {
    const node = frameRef.current;
    if (node === null) return;
    const measure = () => {
      const box = node.getBoundingClientRect();
      setFrameSize({ width: box.width, height: box.height });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <ChartFrame ref={frameRef} role="img" aria-label={`${nameA} ${vsLabel} ${nameB}`}>
      {isPrerender ? null : (
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart
            data={points}
            outerRadius={frameSize !== null ? radarOuterRadius(frameSize.width, frameSize.height) : "62%"}
            margin={RADAR_MARGIN}
          >
            <PolarGrid stroke={chrome.grid} />
            <PolarAngleAxis dataKey="label" tick={{ fill: chrome.tick, fontSize: 11 }} />
            <PolarRadiusAxis
              angle={90}
              domain={[0, 100]}
              ticks={[50]}
              tick={{ fill: chrome.tick, fontSize: 12 }}
              axisLine={false}
              tickFormatter={() => ""}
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
      {!isPrerender && frameSize !== null && (() => {
        const ringRadius = radarReferenceRadius(frameSize.width, frameSize.height);
        const cx = frameSize.width / 2;
        const cy = frameSize.height / 2;
        return (
          <svg
            aria-hidden="true"
            focusable="false"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
            viewBox={`0 0 ${frameSize.width} ${frameSize.height}`}
          >
            <circle cx={cx} cy={cy} r={ringRadius} fill="none" stroke={chrome.referenceRing} strokeWidth={2} />
            <text x={cx + ringRadius + 8} y={cy + 4} fill={chrome.tick} fontSize={12} fontWeight={600}>
              50%
            </text>
          </svg>
        );
      })()}
    </ChartFrame>
  );
};

export default MatchupRadar;
