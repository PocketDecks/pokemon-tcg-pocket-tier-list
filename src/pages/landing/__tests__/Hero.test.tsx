import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import Hero from "../Hero";

const state = vi.hoisted(() => ({
  decks: null as unknown[] | null,
  tiers: [] as unknown[],
}));

vi.mock("../../../app/use-decks", () => ({
  useDecks: () => ({ decks: state.decks, metaShareBySlug: null }),
}));

vi.mock("../../../app/use-deck-tiers", () => ({
  default: () => state.tiers,
}));

vi.mock("../../../components/DeckCard", () => ({
  HERO_PRIMARY_SIZES: "(max-width: 900px) calc((100vw - 14.6rem) / 4), 184px",
  HERO_SECONDARY_SIZES: "(max-width: 900px) calc((100vw - 14.6rem) / 8), 96px",
  default: ({ lazy, primarySizes, secondarySizes }: { lazy?: boolean; primarySizes?: string; secondarySizes?: string }) => (
    <div
      data-testid="deck-card"
      data-lazy={lazy ? "true" : "false"}
      data-primary-sizes={primarySizes}
      data-secondary-sizes={secondarySizes}
    />
  ),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("Hero", () => {
  it("lazy-loads only populated hero cards hidden at the mobile breakpoint", () => {
    state.decks = [{}];
    state.tiers = [
      {
        label: "S",
        color: "#fff",
        decks: [1, 2, 3, 4, 5].map((rank) => ({ id: `deck-${rank}`, powerScore: rank })),
      },
    ];

    render(
      <MemoryRouter>
        <Hero />
      </MemoryRouter>
    );

    const cards = screen.getAllByTestId("deck-card");
    expect(cards).toHaveLength(5);
    expect(cards.map((card) => card.getAttribute("data-lazy"))).toEqual([
      "false",
      "false",
      "false",
      "true",
      "true",
    ]);
    cards.forEach((card) => {
      expect(card).toHaveAttribute("data-primary-sizes", "(max-width: 900px) calc((100vw - 14.6rem) / 4), 184px");
      expect(card).toHaveAttribute("data-secondary-sizes", "(max-width: 900px) calc((100vw - 14.6rem) / 8), 96px");
    });
  });

  it("uses the tier-list image when deck data resolves without ranked tiers", () => {
    state.decks = [];
    state.tiers = [];

    render(
      <MemoryRouter>
        <Hero />
      </MemoryRouter>
    );

    expect(screen.getByRole("img", { name: "header.tierList" })).toHaveAttribute(
      "src",
      "/assets/hero/tier-list.webp"
    );
    expect(screen.queryByText("S")).not.toBeInTheDocument();
  });

  it("keeps skeleton rows while deck data is unresolved", () => {
    state.decks = null;
    state.tiers = [];

    render(
      <MemoryRouter>
        <Hero />
      </MemoryRouter>
    );

    expect(screen.queryByRole("img", { name: "header.tierList" })).not.toBeInTheDocument();
    expect(screen.getByText("S")).toBeInTheDocument();
  });
});
