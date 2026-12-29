import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface SeoCopy {
  tierList: { calcBody: string };
  hub: { liveStatus: string };
  deckDetail: { winRate: string };
  statistics: { matrixBody: string };
}

const localePath = (name: string) => `${process.cwd()}/src/locales/${name}`;
const read = (name: string): SeoCopy => {
  const value: unknown = JSON.parse(readFileSync(localePath(name), "utf8"));
  if (
    typeof value === "object" && value !== null &&
    "tierList" in value && typeof value.tierList === "object" && value.tierList !== null &&
    "calcBody" in value.tierList && typeof value.tierList.calcBody === "string" &&
    "hub" in value && typeof value.hub === "object" && value.hub !== null &&
    "liveStatus" in value.hub && typeof value.hub.liveStatus === "string" &&
    "deckDetail" in value && typeof value.deckDetail === "object" && value.deckDetail !== null &&
    "winRate" in value.deckDetail && typeof value.deckDetail.winRate === "string" &&
    "statistics" in value && typeof value.statistics === "object" && value.statistics !== null &&
    "matrixBody" in value.statistics && typeof value.statistics.matrixBody === "string"
  ) {
    return {
      tierList: { calcBody: value.tierList.calcBody },
      hub: { liveStatus: value.hub.liveStatus },
      deckDetail: { winRate: value.deckDetail.winRate },
      statistics: { matrixBody: value.statistics.matrixBody },
    };
  }
  throw new Error(`${name} has an unexpected shape`);
};

describe("SEO metric copy", () => {
  it.each(["en_seo.json", "ja_seo.json"])("%s drops the false top-cut claim", (name) => {
    const raw = readFileSync(localePath(name), "utf8").toLowerCase();
    expect(raw).not.toContain("top-cut");
    expect(raw).not.toContain("top cut");
    expect(raw).not.toContain("\u4e0a\u4f4d\u5165\u8cd3");
  });

  it.each(["en_seo.json", "ja_seo.json"])("%s names Power Score, its six equal bands and coverage gating", (name) => {
    const copy = read(name).tierList.calcBody;
    const hasPower = /power score|\u30d1\u30ef\u30fc\u30b9\u30b3\u30a2/i.test(copy);
    const hasSix = /six equal bands|6\u7b49\u5206/.test(copy);
    const hasUnranked = /unranked|\u30e9\u30f3\u30af\u5916/.test(copy);
    expect(hasPower).toBe(true);
    expect(hasSix).toBe(true);
    expect(hasUnranked).toBe(true);
  });

  it.each(["en_seo.json", "ja_seo.json"])("%s distinguishes the observed combined hub rate from the observed detail rate", (name) => {
    const seo = read(name);
    expect(seo.hub.liveStatus).toMatch(/observed|観測/);
    expect(seo.deckDetail.winRate).toMatch(/observed|観測/);
    expect(seo.deckDetail.winRate).toContain("{{winRate}}");
  });

  it.each(["en_seo.json", "ja_seo.json"])("%s explains the matchup games count", (name) => {
    const copy = read(name).statistics.matrixBody;
    expect(copy).toMatch(/number of games|\u8a66\u5408\u6570/);
  });
});
