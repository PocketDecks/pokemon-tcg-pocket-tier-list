import { describe, expect, it } from "vitest";
import expansions from "pokemon-tcg-pocket-cards-core/expansions";
import {
  DELUXE_EXPANSION_IDS,
  expansionCode,
  isListedExpansion,
  newestExpansion,
  SPECIAL_PACK_EXPANSION_IDS,
} from "../expansion-policy.mjs";

type Entry = { id: string; name: string; release_date: string | null };

const fixture: Entry[] = [
  { id: "b4", name: "Ruler of the Skies", release_date: "2026-07-30" },
  { id: "pa", name: "Promo-A", release_date: null },
  { id: "pb", name: "Promo-B", release_date: null },
  { id: "b4a", name: "Team Rocket's Ambition", release_date: "2026-08-27" },
  { id: "b4b", name: "Deluxe Pack: Mega", release_date: "2026-09-30" },
];

describe("expansion policy", () => {
  it("picks the newest dated set that is not a deluxe reprint", () => {
    expect(newestExpansion(fixture)?.id).toBe("b4a");
  });

  it("ignores a promo appended after the newest set", () => {
    const appended = [...fixture, { id: "pc", name: "Promo-C", release_date: null }];
    expect(newestExpansion(appended)?.id).toBe("b4a");
  });

  it("returns null when no set is eligible", () => {
    expect(newestExpansion([fixture[1], fixture[4]])).toBeNull();
  });

  it("breaks a same-date tie with the lexically larger id in either order", () => {
    const sameDate: Entry[] = [
      { id: "b4a", name: "Team Rocket's Ambition", release_date: "2026-08-27" },
      { id: "b4c", name: "Mega Rising", release_date: "2026-08-27" },
    ];
    expect(newestExpansion(sameDate)?.id).toBe("b4c");
    expect(newestExpansion([...sameDate].reverse())?.id).toBe("b4c");
  });

  it("keeps promo pools listed and drops deluxe sets", () => {
    expect(fixture.flatMap((e) => (isListedExpansion(e) ? [e.id] : []))).toEqual([
      "b4",
      "pa",
      "pb",
      "b4a",
    ]);
  });

  it("knows every deluxe set in the installed package", () => {
    const deluxe = (expansions as Entry[])
      .filter((e) => e.name.startsWith("Deluxe Pack"))
      .map((e) => e.id);
    expect(deluxe.length).toBeGreaterThan(0);
    for (const id of deluxe) expect(DELUXE_EXPANSION_IDS.has(id)).toBe(true);
  });

  it("knows every special pack in the installed package", () => {
    const special = (expansions as Entry[])
      .filter((e) => e.name === "First Partners")
      .map((e) => e.id);
    expect(special).toEqual(["sp1"]);
    for (const id of special) expect(SPECIAL_PACK_EXPANSION_IDS.has(id)).toBe(true);
  });

  it("does not list a special pack or pick it as newest on a shared release date", () => {
    const entries: Entry[] = [
      { id: "c1", name: "Dual Fusion", release_date: "2026-10-29" },
      { id: "sp1", name: "First Partners", release_date: "2026-10-29" },
    ];
    expect(isListedExpansion(entries[1])).toBe(false);
    expect(newestExpansion(entries)?.id).toBe("c1");
    expect(newestExpansion([...entries].reverse())?.id).toBe("c1");
  });

  it("names the newest eligible set in the installed package", () => {
    const newest = newestExpansion(expansions as Entry[]);
    expect(newest).not.toBeNull();
    if (!newest) throw new Error("missing newest expansion");
    expect(DELUXE_EXPANSION_IDS.has(newest.id)).toBe(false);
    expect(newest.release_date).not.toBeNull();
  });
});

describe("expansionCode", () => {
  it.each([
    ["a1", "A1"],
    ["a1a", "A1a"],
    ["b4b", "B4b"],
    ["c1", "C1"],
    ["pa", "PA"],
    ["pc", "PC"],
  ])("shows set id %s as %s", (id, code) => {
    expect(expansionCode(id)).toBe(code);
  });
});
