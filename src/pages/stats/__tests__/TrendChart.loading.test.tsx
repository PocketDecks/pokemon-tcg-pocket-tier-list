import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "../../../contexts/ThemeContext";
import TrendChart from "../TrendChart";

const baseProps = {
    data: [],
    names: [],
    title: "statistics.trends",
    failed: false,
    isLoading: false,
    loadingLabel: "common.loading",
    noDataLabel: "statistics.noTrends",
    activeSeries: null,
    pinnedSeries: null,
    formatDay: (value: string) => value,
    seriesLabel: (name: string) => name,
    onHover: () => {},
    onPin: () => {},
};

const renderChart = (props: Partial<typeof baseProps> = {}) =>
    render(
        <ThemeProvider>
            <TrendChart {...baseProps} {...props} />
        </ThemeProvider>
    );

describe("TrendChart loading state", () => {
    beforeEach(() => {
        Object.defineProperty(window, "matchMedia", {
            writable: true,
            value: () => ({
                matches: false,
                addEventListener: () => {},
                removeEventListener: () => {},
            }),
        });
    });
    it("shows an accessible loading state instead of an empty chart", () => {
        renderChart({ isLoading: true });

        expect(screen.getByRole("status")).toHaveTextContent("common.loading");
        expect(screen.queryByText("statistics.noTrends")).not.toBeInTheDocument();
    });

    it("still shows the unavailable label when the request fails", () => {
        renderChart({ failed: true });

        expect(screen.getByText("statistics.noTrends")).toBeInTheDocument();
    });
});
