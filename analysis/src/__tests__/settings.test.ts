import expansions from "pokemon-tcg-pocket-cards/data/v5/expansions.json";
import { DELUXE_SET_IDS, EXCLUDED_SET_IDS, EXPANSION_RELEASE_DATE, latestReleaseDate, PROMO_SET_IDS, SPECIAL_PACK_SET_IDS } from "../settings";

// The win-rate weight ramp is timed from the newest expansion. That date is
// derived from the package, so it has to keep agreeing with the package rather
// than with a constant that drifts.
describe("EXPANSION_RELEASE_DATE", () => {
  const list = expansions as { id: string; release_date: string | null }[];

  it("matches the newest dated non-reprint expansion in the package", () => {
    const expected = [...list]
      .filter((e) => e.release_date && !EXCLUDED_SET_IDS.has(e.id))
      .map((e) => e.release_date as string)
      .sort()
      .pop();

    expect(expected).toBeDefined();
    expect(EXPANSION_RELEASE_DATE.toISOString().slice(0, 10)).toBe(expected);
  });

  it("is never a dated promo set", () => {
    const promoDates = list
      .filter((e) => PROMO_SET_IDS.has(e.id))
      .map((e) => e.release_date)
      .filter((date): date is string => date !== null);
    expect(promoDates.length).toBeGreaterThan(0);
    expect(promoDates).not.toContain(EXPANSION_RELEASE_DATE.toISOString().slice(0, 10));
  });

  it("does not match a deluxe reprint set", () => {
    for (const id of DELUXE_SET_IDS) {
      const reprint = list.find((e) => e.id === id);
      if (reprint?.release_date) {
        expect(EXPANSION_RELEASE_DATE.toISOString().slice(0, 10)).not.toBe(
          reprint.release_date
        );
      }
    }
  });
});

describe("latestReleaseDate", () => {
  const fixture = [
    { id: "b4", name: "Ruler of the Skies", release_date: "2026-07-30" },
    { id: "pa", name: "Promo-A", release_date: "2026-09-01" },
    { id: "b4a", name: "Team Rocket's Ambition", release_date: "2026-08-27" },
    { id: "b4b", name: "Deluxe Pack: Mega", release_date: "2026-09-30" },
    { id: "pc", name: "Promo-C", release_date: "2026-09-15" },
  ];

  it("skips deluxe reprints and dated promos", () => {
    expect(latestReleaseDate(fixture).toISOString().slice(0, 10)).toBe("2026-08-27");
  });

  it("knows every promo set in the installed package", () => {
    const list = expansions as { id: string }[];
    const promos = list.filter((e) => /^p[a-z]$/.test(e.id)).map((e) => e.id);
    expect(promos.length).toBeGreaterThan(0);
    for (const id of promos) expect(PROMO_SET_IDS.has(id)).toBe(true);
  });

  it("knows every deluxe set in the installed package", () => {
    const list = expansions as { id: string; name: string }[];
    const deluxe = list.filter((e) => e.name.startsWith("Deluxe Pack")).map((e) => e.id);
    expect(deluxe.length).toBeGreaterThan(0);
    for (const id of deluxe) expect(DELUXE_SET_IDS.has(id)).toBe(true);
  });

  it("knows every special pack in the installed package", () => {
    const list = expansions as { id: string; name: string }[];
    const special = list.filter((e) => e.name === "First Partners").map((e) => e.id);
    expect(special).toEqual(["sp1"]);
    for (const id of special) expect(SPECIAL_PACK_SET_IDS.has(id)).toBe(true);
  });

  it("skips a special pack even when it is the newest dated set", () => {
    const fixture = [
      { id: "c1", name: "Dual Fusion", release_date: "2026-10-29" },
      { id: "sp1", name: "First Partners", release_date: "2026-11-05" },
    ];
    expect(latestReleaseDate(fixture).toISOString().slice(0, 10)).toBe("2026-10-29");
  });
});
