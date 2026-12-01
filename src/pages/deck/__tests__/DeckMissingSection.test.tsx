/** Collection-aware guidance (T06): the missing-marks section, persistence of
 * the collection and its recovery action across a reload, swap affordability
 * on the required/available model, verified acquisition amounts, and the
 * transport guard that keeps collection data inside the application. */
import { useContext, useEffect, useRef } from "react";
import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, waitFor, act } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import MissingContextProvider, { MissingContext } from "../../../components/MissingContext";
import DeckMissingSection from "../DeckMissingSection";
import SwapCollectionTag, { addedCardAffordable } from "../SwapCollectionTag";
import { resetAcquisitionCache, loadAcquisition } from "../../../app/acquisition-api";
import fs from "node:fs";
import i18n from "../../../i18n";

const CHARMANDER = "a1-033";
const CHARMANDER_ALT = "b2b-007";
const HOOPA = "b4-103";
const NO_DATA = "zz-999";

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
    resetAcquisitionCache();
    await i18nReady();
  });
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("dbg: loads the subset in this worker", async () => {
    const map = await loadAcquisition();
    fs.writeFileSync("/tmp/acq-dbg2.txt", JSON.stringify({ entries: Object.keys(map).length, hoopa: map["b4-103"] ?? null }));
    expect(Object.keys(map).length).toBeGreaterThan(0);
  });

  it("stays hidden for an empty collection", () => {
    renderSection([CHARMANDER]);
    expect(screen.queryByTestId("deck-missing-section")).toBeNull();
  });

  it("shows missing marks with quantities and the verified fixture amounts", async () => {
    // pinned fixture from the collection export: b4-103 pack "Ruler of the
    // Skies", pack_points 500, trade_cost 5000
    renderSection([HOOPA], [HOOPA]);
    const section = screen.getByTestId("deck-missing-section");
    // the lazy subset resolves outside act in production too; flush it here
    await act(async () => {
      await loadAcquisition();
    });
    expect(section.textContent).toContain("Ruler of the Skies");
    expect(section.textContent).toContain("500");
    expect(section.textContent).toContain("5000");
  }, 30000);

  it("labels unknown acquisition data honestly instead of inventing amounts", async () => {
    renderSection([NO_DATA], [NO_DATA]);
    await waitFor(() => expect(screen.getByTestId("deck-missing-section").textContent).toContain("1×"));
    expect(screen.getByTestId("deck-missing-section").textContent).toContain("no acquisition data in the catalogue");
  });

  it("counts marks on cards outside this list separately", () => {
    renderSection([CHARMANDER], [CHARMANDER, "c1-018", "c1-018"]);
    const section = screen.getByTestId("deck-missing-section");
    expect(section.textContent).toContain("1× Charmander");
    // the count is distinct cards outside this list; interpolation is filled
    expect(section.textContent).toMatch(/1 more mark on cards outside this list/);
    expect(section.textContent).not.toContain("{{count}}");
  });

  it("persists marks across a provider remount (reload)", async () => {
    const first = renderSection([CHARMANDER], [CHARMANDER, CHARMANDER]);
    await waitFor(() => expect(first.getByTestId("deck-missing-section")).toBeTruthy());
    first.unmount();
    const second = renderSection([CHARMANDER]);
    expect(second.getByTestId("deck-missing-section").textContent).toContain("2× Charmander");
    second.unmount();
  });

  it("keeps the recovery action alive after reload: undo still removes the last batch", () => {
    // model the reload directly: marks and their history are already stored
    window.localStorage.setItem("pd-missing-v1", JSON.stringify([CHARMANDER, CHARMANDER]));
    window.localStorage.setItem("pd-missing-history-v1", JSON.stringify([[CHARMANDER, CHARMANDER]]));
    let mountedCanUndo = false;
    let undoRan = false;
    const Probe = () => {
      const { canUndo, missingCounts, undoMissing } = useContext(MissingContext);
      useEffect(() => {
        if (canUndo) {
          mountedCanUndo = true;
          undoRan = true;
          undoMissing();
        }
      }, [canUndo, undoMissing]);
      return <span>{Object.keys(missingCounts).length}</span>;
    };
    render(
      <MissingContextProvider>
        <Probe />
      </MissingContextProvider>
    );
    // the persisted history restores the recovery action after reload
    expect(mountedCanUndo).toBe(true);
    expect(undoRan).toBe(true);
    // the user's undo removed the persisted batch
    expect(screen.getByText("0")).toBeTruthy();
    expect(window.localStorage.getItem("pd-missing-v1")).toBe("[]");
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

  it("treats alternate printings as separate marks by id", () => {
    // the collection marks each printing id separately: a mark on b2b-007
    // never consumes the copies of a1-033 in this list
    renderSection([CHARMANDER], [CHARMANDER_ALT]);
    const section = screen.getByTestId("deck-missing-section");
    expect(section.textContent).not.toContain("Charmander");
    expect(section.textContent).toMatch(/1 more mark on cards outside this list/);
  });

  it("carries the changing-costs caveat when amounts are shown", async () => {
    renderSection([HOOPA], [HOOPA]);
    await act(async () => {
      await loadAcquisition();
    });
    expect(screen.getByTestId("deck-missing-section").textContent).toContain("500");
    expect(screen.getByTestId("deck-missing-section").textContent).toContain("costs can change between sets");
  }, 30000);

  it("sends nothing anywhere: no transport call during render or collection updates", async () => {
    const transportCalls: string[] = [];
    vi.spyOn(window, "fetch").mockImplementation((input) => {
      transportCalls.push(String(input));
      throw new Error("transport must not be used");
    });
    const send = "sendBeacon" in navigator ? vi.spyOn(navigator, "sendBeacon").mockImplementation(() => true) : null;
    const first = renderSection([CHARMANDER], [CHARMANDER]);
    await waitFor(() => expect(first.getByTestId("deck-missing-section")).toBeTruthy());
    // an update through the same provider must stay inside the app too
    first.unmount();
    const second = renderSection([CHARMANDER], [CHARMANDER_ALT]);
    await waitFor(() => expect(second.getByTestId("deck-missing-section")).toBeTruthy());
    expect(transportCalls).toHaveLength(0);
    if (send) expect(send).not.toHaveBeenCalled();
  }, 30000);

  it("tags a swap as affordable when one mark leaves the required copy", () => {
    // one a2-150-style mark: two copies minus one mark leaves one available
    // copy, which satisfies a one-copy requirement
    renderTag([CHARMANDER], [CHARMANDER]);
    const tag = screen.getByTestId("swap-collection-tag");
    expect(tag.getAttribute("data-owned")).toBe("true");
    expect(tag.textContent).toContain("added card in your collection");
  });

  it("tags a swap as blocked when the marks exceed the available copies", () => {
    // two marks leave zero copies: a genuinely insufficient control
    renderTag([CHARMANDER, CHARMANDER], [CHARMANDER]);
    const tag = screen.getByTestId("swap-collection-tag");
    expect(tag.getAttribute("data-owned")).toBe("false");
    expect(tag.textContent).toContain("added card marked missing ×1");
  });

  it("tags a two-copy requirement as blocked by a single mark", () => {
    renderTag([CHARMANDER], [CHARMANDER, CHARMANDER]);
    const tag = screen.getByTestId("swap-collection-tag");
    expect(tag.getAttribute("data-owned")).toBe("false");
    expect(tag.textContent).toContain("added card marked missing ×1");
  });

  it("checks the affordability helper directly at the boundary", () => {
    expect(addedCardAffordable(1, 0)).toBe(true);
    expect(addedCardAffordable(1, 1)).toBe(true);
    expect(addedCardAffordable(2, 1)).toBe(false);
    expect(addedCardAffordable(1, 2)).toBe(false);
    expect(addedCardAffordable(2, 0)).toBe(true);
  });
});
