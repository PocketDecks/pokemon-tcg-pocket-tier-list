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
} from "recharts";
import type { TooltipContentProps } from "recharts";
import { isPrerender } from "../../app/prerender";
import { chartChrome, chartChromeInk } from "../../styles/theme-tokens";
import type { ThemeName } from "../../styles/theme-tokens";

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
  const inner = Math.min(
    width - RADAR_MARGIN.left - RADAR_MARGIN.right,
    height - RADAR_MARGIN.top - RADAR_MARGIN.bottom
  );
  const scale = width >= 700 ? 0.5 : 0.42;
  const radius = inner * scale;
  return width >= 700 ? Math.max(radius - 22, 0) : radius;
};

export const radarReferenceRadius = (width: number, height: number): number =>
  radarOuterRadius(width, height) * 0.5;

const isRadarPoint = (value: unknown): value is RadarPoint =>
  typeof value === "object" &&
  value !== null &&
  "label" in value &&
  typeof value.label === "string" &&
  "opponent" in value &&
  typeof value.opponent === "string" &&
  "a" in value &&
  typeof value.a === "number" &&
  "b" in value &&
  typeof value.b === "number" &&
  "aGames" in value &&
  typeof value.aGames === "number" &&
  "bGames" in value &&
  typeof value.bGames === "number" &&
  "share" in value &&
  (value.share === null || typeof value.share === "string");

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
  min-width: 26rem;
  max-width: 34rem;
  padding: 1.4rem 1.6rem;
  border-radius: 1rem;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  box-shadow: 0 0.8rem 2.4rem var(--shadow-strong);
  font-size: 1.5rem;
  line-height: 1.45;
  color: var(--main);
`;

const TooltipTitle = styled.p`
  margin-bottom: 0.8rem;
  font-size: 1.6rem;
  font-weight: 700;
  line-height: 1.3;
`;

const TooltipRow = styled.div<{ $color: string }>`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1.6rem;
  color: var(--main);

  & > strong {
    color: ${(props) => props.$color};
    font-size: 1.8rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
`;

const TooltipDot = styled.span<{ $color: string }>`
  display: inline-block;
  width: 1rem;
  height: 1rem;
  margin-right: 0.8rem;
  border-radius: 50%;
  background: ${(props) => props.$color};
  vertical-align: baseline;
`;

const TooltipMeta = styled.p`
  margin-top: 0.8rem;
  padding-top: 0.8rem;
  border-top: 1px solid var(--line);
  color: var(--main);
  font-size: 1.4rem;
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
    const point: unknown = payload?.[0]?.payload;
    if (!active || !isRadarPoint(point)) return null;
    return (
      <TooltipCard>
        <TooltipTitle>{point.opponent}</TooltipTitle>
        <TooltipRow $color={first}>
          <span>
            <TooltipDot $color={first} aria-hidden="true" />
            {nameA}
          </span>
          <strong>{`${point.a}%`}</strong>
        </TooltipRow>
        <TooltipRow $color={second}>
          <span>
            <TooltipDot $color={second} aria-hidden="true" />
            {nameB}
          </span>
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
            accessibilityLayer={false}
            outerRadius={frameSize !== null ? radarOuterRadius(frameSize.width, frameSize.height) : "50%"}
            margin={RADAR_MARGIN}
          >
            <PolarGrid stroke={chrome.grid} />
            <PolarAngleAxis dataKey="label" tick={{ fill: chrome.tick, fontSize: 13 }} />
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
            <Tooltip
              content={renderTooltip}
              cursor={{ stroke: chrome.cursor }}
              wrapperStyle={{ zIndex: 2 }}
            />
          </RadarChart>
        </ResponsiveContainer>
      )}
      {!isPrerender && frameSize !== null && (() => {
        const ringRadius = radarReferenceRadius(frameSize.width, frameSize.height);
        const cx = frameSize.width / 2;
        const cy = frameSize.height / 2;
        const label = "50%";
        const labelWidth = 52;
        const labelX = Math.min(cx + ringRadius + 10, frameSize.width - labelWidth - 4);
        return (
          <svg
            aria-hidden="true"
            focusable="false"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
            viewBox={`0 0 ${frameSize.width} ${frameSize.height}`}
          >
            <circle cx={cx} cy={cy} r={ringRadius} fill="none" stroke={chrome.referenceRing} strokeWidth={2} />
            <rect x={labelX} y={cy - 13} width={labelWidth} height={26} rx={13} fill={chrome.referenceRing} />
            <text
              x={labelX + labelWidth / 2}
              y={cy + 4}
              fill={chartChromeInk[colors.theme]}
              fontSize={13}
              fontWeight={700}
              textAnchor="middle"
            >
              {label}
            </text>
          </svg>
        );
      })()}
    </ChartFrame>
  );
};

export default MatchupRadar;
