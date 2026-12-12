import { describe, expect, it } from "vitest";
import { shareOverviewLines, type ShareOverviewLabels, type ShareOverviewModel } from "../share-overview";

const labels: ShareOverviewLabels = {
  winRate: "Win rate",
  metaShare: "Meta share",
  games: "Games",
  alternatives: "Alternatives",
  strong: "Strong against",
  weak: "Weak against",
};

const model: ShareOverviewModel = {
  deckName: "Mega Charizard Y ex / Charizard",
  tierLabel: "S",
  tierColour: "#FF7F7F",
  winRate: 0.5,
  metaShare: 0.10713210953957268,
  games: 712,
  alternatives: [
    { removed: "Blue's Provocation", added: "Copycat" },
    { removed: "Cyrus", added: "Sabrina" },
    { removed: "Poké Ball", added: "Pokédex" },
    { removed: "Energy Switch", added: "Earthen Vessel" },
  ],
  strong: [
    { name: "Hoopa ex / Mega Absol ex", winRate: 0.744 },
    { name: "Miraidon ex / Magnezone", winRate: 0.612 },
    { name: "Suicune ex / Baxcalibur", winRate: 0.58 },
  ],
  weak: [
    { name: "Mega Altaria ex / Espeon", winRate: 0.31 },
    { name: "Entei ex / Charizard", winRate: 0.42 },
    { name: "Mega Altaria ex / Greninja", winRate: 0.45 },
  ],
};

describe("shareOverviewLines", () => {
  it("builds the stat figures from the deck's own numbers", () => {
    const lines = shareOverviewLines(model, labels);

    expect(lines.stats).toEqual([
      { label: "Win rate", value: "50%" },
      { label: "Meta share", value: "10.7%" },
      { label: "Games", value: "712" },
    ]);
  });

  it("keeps three alternatives and two matchups each way", () => {
    const lines = shareOverviewLines(model, labels);

    expect(lines.alternatives).toHaveLength(3);
    expect(lines.alternatives[0]).toBe("− Blue's Provocation  →  + Copycat");
    expect(lines.strong).toEqual(["74%  Hoopa ex / Mega Absol ex", "61%  Miraidon ex / Magnezone"]);
    expect(lines.weak).toEqual(["31%  Mega Altaria ex / Espeon", "42%  Entei ex / Charizard"]);
  });

  it("drops figures it does not have instead of printing empty values", () => {
    const lines = shareOverviewLines(
      { ...model, winRate: null, metaShare: null, games: null, alternatives: [], strong: [], weak: [] },
      labels
    );

    expect(lines).toEqual({ stats: [], alternatives: [], strong: [], weak: [] });
  });
});
