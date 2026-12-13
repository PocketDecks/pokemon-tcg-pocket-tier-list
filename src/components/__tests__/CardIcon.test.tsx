import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import CardIcon from "../CardIcon";

describe("CardIcon", () => {
  it("loads right-sized lazy artwork with the remote image as fallback", () => {
    render(
      <CardIcon
        card={{
          id: "a1-001",
          name: "Bulbasaur",
          rarity: "Common",
          pack: "A1",
          type: "Basic",
          supertype: "Pokemon",
          health: 70,
          stage: "",
          image: "https://example.invalid/cards/a1/001.webp",
          ex: false,
          set: "A1",
          deckBuilderNr: 1,
          count: 2,
          score: 1,
          popularity: 0.5,
        }}
      />
    );

    const image = screen.getByAltText("Bulbasaur");
    expect(image.getAttribute("src")).toBe("/thumbs/v3/cards/a1-001-240.webp?v=3");
    expect(image.getAttribute("srcset")).toContain("/thumbs/v3/cards/a1-001-120.webp?v=3 120w");
    expect(image.getAttribute("srcset")).toContain("/thumbs/v3/cards/a1-001-240.webp?v=3 240w");
    expect(image.getAttribute("loading")).toBe("lazy");
  });
});
