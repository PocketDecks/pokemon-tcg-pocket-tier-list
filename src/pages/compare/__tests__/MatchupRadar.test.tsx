import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import MatchupRadar, { radarReferenceRadius, radarOuterRadius } from "../MatchupRadar";
import type { RadarPoint } from "../MatchupRadar";

const chartSpy = vi.hoisted(() => ({
  data: [] as unknown[],
  angleKey: "",
  seriesKeys: [] as string[],
  containerHeight: undefined as number | string | undefined,
  tooltipWrapperStyle: undefined as React.CSSProperties | undefined,
}));

vi.mock("recharts", () => ({
  ResponsiveContainer: ({
    children,
    height,
  }: {
    children: React.ReactNode;
    height?: number | string;
  }) => {
    chartSpy.containerHeight = height;
    return <div>{children}</div>;
  },
  RadarChart: ({ children, data }: { children: React.ReactNode; data: unknown[] }) => {
    chartSpy.data = data;
    return <div>{children}</div>;
  },
  PolarGrid: () => null,
  PolarAngleAxis: ({ dataKey }: { dataKey: string }) => {
    chartSpy.angleKey = dataKey;
    return null;
  },
  PolarRadiusAxis: () => null,
  Radar: ({ dataKey }: { dataKey: string }) => {
    chartSpy.seriesKeys.push(dataKey);
    return <span data-testid={`series-${dataKey}`} />;
  },
  Tooltip: ({ wrapperStyle }: { wrapperStyle?: React.CSSProperties }) => {
    chartSpy.tooltipWrapperStyle = wrapperStyle;
    return null;
  },
}));

const points: RadarPoint[] = [
  { label: "1 Suicune", opponent: "Suicune ex / Baxcalibur", a: 60, b: 35, aGames: 40, bGames: 60, share: "8.0%" },
  { label: "2 Miraidon", opponent: "Miraidon ex / Magnezone", a: 50, b: 55, aGames: 30, bGames: 35, share: "6.0%" },
  { label: "3 Entei", opponent: "Entei ex / Charizard", a: 45, b: 50, aGames: 25, bGames: 28, share: null },
];

describe("MatchupRadar", () => {
  it("plots every point on the label axis with one series per deck", () => {
    render(
      <MatchupRadar
        points={points}
        nameA="Altaria / Espeon"
        nameB="Charizard ex / Pidgeot"
        colors={{ theme: "dark", first: "#256abf", second: "#b8312f" }}
        shareLabel="Meta share"
        gamesLabel={(count) => `${count} games`}
      />
    );

    expect(chartSpy.data).toEqual(points);
    expect(chartSpy.angleKey).toBe("label");
    expect(new Set(chartSpy.seriesKeys)).toEqual(new Set(["a", "b"]));
    expect(chartSpy.seriesKeys).toContain("a");
    expect(chartSpy.seriesKeys).toContain("b");
    expect(screen.getByRole("img", { name: "Altaria / Espeon vs Charizard ex / Pidgeot" })).toBeInTheDocument();
    expect(screen.getByTestId("series-a")).toBeInTheDocument();
    expect(screen.getByTestId("series-b")).toBeInTheDocument();
    expect(chartSpy.data).toHaveLength(3);
  });

  it("sizes the chart container at a non-zero height", () => {
    render(
      <MatchupRadar
        points={points}
        nameA="Altaria / Espeon"
        nameB="Charizard ex / Pidgeot"
        colors={{ theme: "dark", first: "#256abf", second: "#b8312f" }}
        shareLabel="Meta share"
        gamesLabel={(count) => `${count} games`}
      />
    );

    expect(chartSpy.containerHeight).toBe("100%");
    const frame = screen.getByRole("img", { name: "Altaria / Espeon vs Charizard ex / Pidgeot" });
    expect(frame).toHaveStyle({ height: "832px" });
  });

  it("places the 50% reference halfway between centre and the 100% boundary", () => {
    expect(radarOuterRadius(1052, 520)).toBeCloseTo(230, 2);
    expect(radarReferenceRadius(1052, 520)).toBeCloseTo(115, 2);
    expect(radarOuterRadius(1052, 520)).toBeLessThanOrEqual(520 / 2 - 10);
    expect(radarOuterRadius(358, 440)).toBeCloseTo(130.2, 2);
    expect(radarReferenceRadius(358, 440)).toBeCloseTo(65.1, 2);
    expect(radarReferenceRadius(1052, 520) * 2).toBeCloseTo(radarOuterRadius(1052, 520), 6);
  });

  it("lifts the tooltip above the 50% ring overlay so its label cannot clip tooltip text", () => {
    render(
      <MatchupRadar
        points={points}
        nameA="Altaria / Espeon"
        nameB="Charizard ex / Pidgeot"
        colors={{ theme: "dark", first: "#256abf", second: "#b8312f" }}
        shareLabel="Meta share"
        gamesLabel={(count) => `${count} games`}
      />
    );
    expect(chartSpy.tooltipWrapperStyle?.zIndex).toBeGreaterThan(0);
  });
});
