/** Collection-aware guidance (T06): the missing-marks section, persistence of
 * the collection across a reload, swap affordability tags and the guarantee
 * that nothing here mutates the collection or reports it anywhere. */
import { useContext, useEffect, useRef } from "react";
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import MissingContextProvider, { MissingContext } from "../../../components/MissingContext";
import DeckMissingSection from "../DeckMissingSection";
import SwapCollectionTag from "../SwapCollectionTag";
import { CARDS_BY_ID } from "../../../app/cards-api";
import i18n from "../../../i18n";

const CHARMANDER = "a1-033";
const CHARMANDER_ALT = "b2b-007";

const MarkOnMount = ({ ids }: { ids: readonly string[] }) => {
  const { addMissing } = useContext(MissingContext);
  const fired = useRef(false);
  useEffect(() => {
    if (fired.current || ids.length === 0) return;
    fired.current = true;
    addMissing([...ids]);
  }, [addMissing, ids]);
  return null;
};

const renderSection = (listCardIds: string[], marks: readonly string[] = []) =>
  render(
    <MissingContextProvider>
      <MemoryRouter>
        <MarkOnMount ids={marks} />
        <DeckMissingSection listCardIds={listCardIds} />
      </MemoryRouter>
    </MissingContextProvider>
  );

const renderTag = (marks: readonly string[], addedIds: readonly string[]) =>
  render(
    <MissingContextProvider>
      <MemoryRouter>
        <MarkOnMount ids={marks} />
        <SwapCollectionTag addedIds={addedIds} />
      </MemoryRouter>
    </MissingContextProvider>
  );

const i18nReady = async () => {
  await i18n.init();
  await i18n.changeLanguage("en");
  await i18n.loadNamespaces("translation");
};

describe("deck missing section (T06)", () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await i18nReady();
  });
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it("stays hidden for an empty collection", () => {
    renderSection([CHARMANDER]);
    expect(screen.queryByTestId("deck-missing-section")).toBeNull();
  });

  it("shows missing marks with quantities and catalogue acquisition data", () => {
    renderSection([CHARMANDER, "c1-018"], [CHARMANDER, CHARMANDER]);
    const section = screen.getByTestId("deck-missing-section");
    expect(section.textContent).toContain("2× Charmander");
    // the acquisition line must come from real catalogue fields, never blank
    expect(section.textContent).toMatch(/from pack|via trade|no acquisition data in the catalogue/);
  });

  it("counts marks on cards outside this list separately", () => {
    renderSection([CHARMANDER], [CHARMANDER, "c1-018", "c1-018"]);
    const section = screen.getByTestId("deck-missing-section");
    expect(section.textContent).toContain("1× Charmander");
    // the count is distinct cards outside this list; interpolation is filled
    expect(section.textContent).toMatch(/1 more mark on cards outside this list/);
    expect(section.textContent).not.toContain("{{count}}");
  });

  it("persists marks across a provider remount (reload)", () => {
    const first = renderSection([CHARMANDER], [CHARMANDER, CHARMANDER]);
    first.unmount();
    const second = renderSection([CHARMANDER]);
    expect(second.getByTestId("deck-missing-section").textContent).toContain("2× Charmander");
    second.unmount();
  });

  it("recovers from corrupt stored marks instead of crashing", () => {
    window.localStorage.setItem("pd-missing-v1", "not-json");
    renderSection([CHARMANDER]);
    expect(screen.queryByTestId("deck-missing-section")).toBeNull();
  });

  it("never mutates the collection: the section renders no buttons or click targets", () => {
    renderSection([CHARMANDER], [CHARMANDER]);
    const section = screen.getByTestId("deck-missing-section");
    expect(section.querySelectorAll("button")).toHaveLength(0);
  });

  it("keeps collection contents out of analytics surfaces", () => {
    renderSection([CHARMANDER], [CHARMANDER]);
    const section = screen.getByTestId("deck-missing-section");
    expect(section.innerHTML).not.toMatch(/data-analytics|gtag|plausible|posthog/i);
    expect(section.querySelectorAll("img, iframe")).toHaveLength(0);
  });

  it("treats alternate printings as separate marks by id", () => {
    // the collection marks each printing id separately: a mark on b2b-007
    // never consumes the copies of a1-033 in this list
    renderSection([CHARMANDER], [CHARMANDER_ALT]);
    const section = screen.getByTestId("deck-missing-section");
    expect(section.textContent).not.toContain("Charmander");
    expect(section.textContent).toMatch(/1 more mark on cards outside this list/);
  });

  it("catalogue acquisition fields drive the guidance line", () => {
    const card = CARDS_BY_ID.get(CHARMANDER) as { pack?: string; pack_points?: number; trade_cost?: number };
    renderSection([CHARMANDER], [CHARMANDER]);
    const text = screen.getByTestId("deck-missing-section").textContent ?? "";
    if (card.pack) {
      expect(text).toContain("from pack");
    } else if (card.trade_cost !== undefined && card.trade_cost !== null) {
      expect(text).toContain("via trade");
    } else {
      expect(text).toContain("no acquisition data in the catalogue");
    }
  });

  it("tags a swap as owned when the added card has no missing marks", () => {
    renderTag([CHARMANDER], ["c1-018"]);
    const tag = screen.getByTestId("swap-collection-tag");
    expect(tag.getAttribute("data-owned")).toBe("true");
    expect(tag.textContent).toContain("added card in your collection");
  });

  it("tags a swap as unavailable when the added card is marked missing", () => {
    renderTag(["c1-018"], ["c1-018"]);
    const tag = screen.getByTestId("swap-collection-tag");
    expect(tag.getAttribute("data-owned")).toBe("false");
    expect(tag.textContent).toContain("added card marked missing ×1");
  });
});
