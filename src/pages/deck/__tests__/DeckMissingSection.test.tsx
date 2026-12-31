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
import { requireElement } from "../../../test-utils/dom";
import SwapCollectionTag, { addedCardAffordable } from "../SwapCollectionTag";
import { resetAcquisitionCache, loadAcquisition } from "../../../app/acquisition-api";
import i18n from "../../../i18n";
import { isStyleRule } from "../../../test-utils/css-rules";
import { SwapLabel, SwapName } from "../deck-page.styles";

const Probe = () => {
      const { canUndo, undoMissing } = useContext(MissingContext);
      const fired = useRef(false);
      useEffect(() => {
        if (fired.current || !canUndo) return;
        fired.current = true;
        undoMissing();
      }, [canUndo, undoMissing]);
      return <button type="button" onClick={undoMissing}>undo</button>;
    };
const assertNoTransportDom = (section: HTMLElement) => {
      // the section must contain no transport-capable DOM: no scripts, no
      // pixel images, no frames and no tracking-shaped attributes
      expect(section.querySelectorAll("script")).toHaveLength(0);
      expect(section.querySelectorAll("img")).toHaveLength(0);
      expect(section.querySelectorAll("iframe")).toHaveLength(0);
      for (const el of section.querySelectorAll("*")) {
        const attrs = [...el.attributes].map((a) => a.name);
        expect(attrs.some((n) => /pixel|analytics|beacon|track/i.test(n))).toBe(false);
      }
    };
const CHARMANDER = "a1-033";
const CHARMANDER_ALT = "b2b-007";
const HOOPA = "b4-103";
const NO_DATA = "zz-999";

/** The styled-components declarations emitted for an element's classes. */
const rulesFor = (className: string): string => {
  const classes = className.split(/\s+/);
  const rules: string[] = [];
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (isStyleRule(rule) && classes.some((name) => rule.selectorText?.includes(`.${name}`))) {
        rules.push(rule.style.cssText);
      }
    }
  }
  return rules.join("\n");
};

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
  it("declares a wrapping, untruncated card name beside the warning label", () => {
    // the 320px fault: an ellipsis name starves to "C…" next to the label;
    // the style must wrap and keep the name floor, never clip. jsdom has no
    // layout, so this guard reads the declarations; the rendered width and
    // line count are measured in the browser probe.
    const view = render(
      <SwapLabel>
        <SwapName>Copycat</SwapName>
      </SwapLabel>
    );
    const name = view.getByText("Copycat");
    const nameDeclarations = rulesFor(name.className);
    expect(nameDeclarations).toContain("min-width: 8rem");
    expect(nameDeclarations).not.toContain("white-space: nowrap");
    expect(nameDeclarations).not.toContain("text-overflow: ellipsis");
    // a height cap or hidden overflow would clip a wrapped name silently
    expect(nameDeclarations).not.toMatch(/max-height:/);
    expect(nameDeclarations).not.toMatch(/-webkit-line-clamp/);
    expect(nameDeclarations).not.toMatch(/overflow:\s*hidden/);
    const labelDeclarations = rulesFor(requireElement(name.parentElement).className);
    expect(labelDeclarations).toContain("flex-wrap: wrap");
    expect(labelDeclarations).not.toMatch(/overflow:\s*hidden/);
  });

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

  it("stays hidden for an empty collection", () => {
    renderSection([CHARMANDER]);
    expect(screen.queryByTestId("deck-missing-section")).toBeNull();
  });

  it("shows missing marks with quantities and the verified fixture amounts", async () => {
    // pinned fixture from the collection export: b4-103 pack "Ruler of the
    // Skies", pack_points 500, trade_cost 5000; each amount sits beside its
    // own translated label and the card identity
    renderSection([HOOPA], [HOOPA]);
    const section = screen.getByTestId("deck-missing-section");
    // the lazy subset resolves outside act in production too; flush it here
    await act(async () => {
      await loadAcquisition();
    });
    const text = section.textContent ?? "";
    expect(text).toContain("1× Hoopa ex");
    expect(text).toContain("Ruler of the Skies");
    expect(text).toContain(`${i18n.t("deckPage.packPoints")}: 500`);
    expect(text).toContain(`${i18n.t("deckPage.viaTrade")}: 5000`);
  }, 30_000);

  it("labels unknown acquisition data honestly instead of inventing amounts", async () => {
    renderSection([NO_DATA], [NO_DATA]);
    await waitFor(() => expect(screen.getByTestId("deck-missing-section").textContent).toContain("1×"));
    expect(screen.getByTestId("deck-missing-section").textContent).toContain("no acquisition data in the catalogue");
  });

  it("counts marked copies, not distinct ids, for cards outside this list (F35)", () => {
    renderSection([CHARMANDER], [CHARMANDER, "c1-018", "c1-018"]);
    const section = screen.getByTestId("deck-missing-section");
    expect(section.textContent).toContain("1× Charmander");
    // one card with two marks counts as two marked copies
    expect(section.textContent).toMatch(/2 more marks on cards outside this list/);
    expect(section.textContent).not.toContain("{{count}}");
  });

  it("sums marked copies across several outside-list cards (F35)", () => {
    renderSection([CHARMANDER], [CHARMANDER, "c1-018", "c1-018", "b4-103", "b4-103"]);
    const section = screen.getByTestId("deck-missing-section");
    // two cards with two marks each: four marked copies outside this list
    expect(section.textContent).toMatch(/4 more marks on cards outside this list/);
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

  it("recovers marks from a version without the history key and clears the exhausted history", () => {
    // the preceding release stored marks only; a reload of that state must
    // still offer the recovery action, keeping the marks until it runs
    window.localStorage.setItem("pd-missing-v1", JSON.stringify([HOOPA, HOOPA, HOOPA]));
    let observedCanUndo = false;
    let undoRan = false;
    const Probe = () => {
      const { canUndo, missingCounts, undoMissing } = useContext(MissingContext);
      const fired = useRef(false);
      useEffect(() => {
        if (fired.current || !canUndo) return;
        fired.current = true;
        observedCanUndo = true;
        undoRan = true;
        undoMissing();
      }, [canUndo, undoMissing]);
      return <span>{Object.keys(missingCounts).length}</span>;
    };
    render(
      <MissingContextProvider>
        <Probe />
      </MissingContextProvider>
    );
    expect(observedCanUndo).toBe(true);
    expect(undoRan).toBe(true);
    // the user's undo removed every persisted mark
    expect(screen.getByText("0")).toBeTruthy();
    expect(window.localStorage.getItem("pd-missing-v1")).toBe("[]");
    // the exhausted history is cleared too: no batch is stored that leaves an
    // enabled Undo with nothing left to remove (F33)
    expect(window.localStorage.getItem("pd-missing-history-v1")).toBe("[]");
  });

  it("keeps the persisted state coherent when a save fails, and undo targets the most recent batch (F34)", async () => {
    // first mark saves cleanly
    renderSection([CHARMANDER], [CHARMANDER]);
    await waitFor(() => expect(window.localStorage.getItem("pd-missing-history-v1")).toBe(JSON.stringify([[CHARMANDER]])));
    cleanup();
    // forward every successful write to real storage; fail only the history
    // write, exactly like a browser quota failure on that one entry
    const originalSetItem = window.Storage.prototype.setItem;
    const writes: [string, string][] = [];
    const failingSetItem = vi.spyOn(window.Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === "pd-missing-history-v1") throw new Error("quota exceeded");
      writes.push([key, value]);
      return originalSetItem.call(this, key, value);
    });
    // a real reload would restore the persisted mark and the new press only
    // adds the second card, so the new session starts from the stored pair
    renderSection([CHARMANDER], ["b4-100"]);
    // the marks mutation reached real storage before the history write failed
    expect(writes.some(([k, v]) => k === "pd-missing-v1" && v === JSON.stringify([CHARMANDER, "b4-100"]))).toBe(true);
    // the failed save was reverted to the previous coherent pair
    expect(writes.some(([k, v]) => k === "pd-missing-v1" && v === JSON.stringify([CHARMANDER]))).toBe(true);
    expect(window.localStorage.getItem("pd-missing-v1")).toBe(JSON.stringify([CHARMANDER]));
    expect(window.localStorage.getItem("pd-missing-history-v1")).toBe(JSON.stringify([[CHARMANDER]]));
    failingSetItem.mockRestore();
    // remount (the reload) and exercise Undo on the coherent persisted state
    let undoRan = false;
    const Probe = () => {
      const { canUndo, missingCounts, undoMissing } = useContext(MissingContext);
      const fired = useRef(false);
      useEffect(() => {
        if (fired.current || !canUndo) return;
        fired.current = true;
        undoRan = true;
        undoMissing();
      }, [canUndo, undoMissing]);
      return <span>{Object.keys(missingCounts).length}</span>;
    };
    render(
      <MissingContextProvider>
        <Probe />
      </MissingContextProvider>
    );
    expect(undoRan).toBe(true);
    // the newest persisted batch was removed
    expect(screen.getByText("0")).toBeTruthy();
    expect(window.localStorage.getItem("pd-missing-v1")).toBe("[]");
  });

  it("keeps the section and its actions usable when the storage getter is denied (F40)", () => {
    // a denied localStorage getter throws on property access itself; the
    // provider must degrade to session-only persistence instead of unmounting
    const descriptor = Object.getOwnPropertyDescriptor(window, "localStorage");
    if (!descriptor) throw new Error("localStorage descriptor unavailable in this environment");
    Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new Error("SecurityError: storage denied"); } });
    try {
      renderSection([CHARMANDER], [CHARMANDER, CHARMANDER]);
      // the hydrated client survives: the in-memory collection renders
      expect(screen.getByTestId("deck-missing-section").textContent).toContain("2× Charmander");
      // a further user action still works within the session
      renderSection([CHARMANDER], [CHARMANDER, CHARMANDER, "c1-018"]);
      expect(screen.getAllByTestId("deck-missing-section")[0].textContent).toContain("2× Charmander");
    } finally {
      Object.defineProperty(window, "localStorage", descriptor);
    }
  });

  it("keeps the collection usable when reading the storage keys is denied (F40)", () => {
    // some browsers deny individual keys rather than the whole getter
    const originalGetItem = window.Storage.prototype.getItem;
    const denied = vi.spyOn(window.Storage.prototype, "getItem").mockImplementation(function (this: Storage, key: string) {
      if (key === "pd-missing-v1" || key === "pd-missing-history-v1") throw new Error("SecurityError: key denied");
      return originalGetItem.call(this, key);
    });
    try {
      renderSection([CHARMANDER], [CHARMANDER, CHARMANDER]);
      expect(screen.getByTestId("deck-missing-section").textContent).toContain("2× Charmander");
      expect(denied).toHaveBeenCalled();
    } finally {
      denied.mockRestore();
    }
  });

  it("recovers marks when the stored history is corrupt", () => {
    window.localStorage.setItem("pd-missing-v1", JSON.stringify([CHARMANDER]));
    window.localStorage.setItem("pd-missing-history-v1", "not-json");
    let observedCanUndo = false;
    let undoRan = false;
    const Probe = () => {
      const { canUndo, missingCounts, undoMissing } = useContext(MissingContext);
      const fired = useRef(false);
      useEffect(() => {
        if (fired.current || !canUndo) return;
        fired.current = true;
        observedCanUndo = true;
        undoRan = true;
        undoMissing();
      }, [canUndo, undoMissing]);
      return <span>{Object.keys(missingCounts).length}</span>;
    };
    render(
      <MissingContextProvider>
        <Probe />
      </MissingContextProvider>
    );
    expect(observedCanUndo).toBe(true);
    expect(undoRan).toBe(true);
    expect(screen.getByText("0")).toBeTruthy();
    expect(window.localStorage.getItem("pd-missing-v1")).toBe("[]");
  });

  it("recovers marks when the stored history is inconsistent with them", async () => {
    // the persisted batch names a card the marks never held: the user's undo
    // clears that dead batch, keeps the marks, and a second undo removes them
    window.localStorage.setItem("pd-missing-v1", JSON.stringify([CHARMANDER, CHARMANDER]));
    window.localStorage.setItem("pd-missing-history-v1", JSON.stringify([["zz-999"]]));
    render(
      <MissingContextProvider>
        <Probe />
      </MissingContextProvider>
    );
    // the dead batch is spent and the marks stay untouched until the action
    await waitFor(() => expect(window.localStorage.getItem("pd-missing-history-v1")).toBe("[]"));
    expect(window.localStorage.getItem("pd-missing-v1")).toBe(JSON.stringify([CHARMANDER, CHARMANDER]));
    // a further user action still recovers the marks
    await act(async () => {
      screen.getByText("undo").click();
    });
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
  }, 30_000);

  it("renders the trade amount under the reader's own trade label (F30)", async () => {
    renderSection([HOOPA], [HOOPA]);
    await act(async () => {
      await loadAcquisition();
    });
    // Japanese must use the supplied translation, not the hard-coded label
    await act(async () => {
      await i18n.changeLanguage("ja");
    });
    expect(screen.getByTestId("deck-missing-section").textContent).toContain("パックポイント: 500");
    expect(screen.getByTestId("deck-missing-section").textContent).toContain("トレード: 5000");
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    expect(screen.getByTestId("deck-missing-section").textContent).toContain("pack points: 500");
    expect(screen.getByTestId("deck-missing-section").textContent).toContain("via trade: 5000");
  }, 30_000);

  it("translates generic acquisition sources instead of showing the catalogue value (F36)", async () => {
    // pa-007 is recorded with the generic source "Shop" in the collection export
    renderSection(["pa-007"], ["pa-007"]);
    await act(async () => {
      await loadAcquisition();
    });
    // English renders the translated generic category, not the raw value
    expect(screen.getByTestId("deck-missing-section").textContent).toContain("from the in-game shop");
    expect(screen.getByTestId("deck-missing-section").textContent).not.toContain("Shop");
    // Japanese renders the supplied translation, not the English value
    await act(async () => {
      await i18n.changeLanguage("ja");
    });
    expect(screen.getByTestId("deck-missing-section").textContent).toContain("ショップ購入");
    expect(screen.getByTestId("deck-missing-section").textContent).not.toContain("Shop");
    // proper pack names still pass through unchanged
    await act(async () => {
      await i18n.changeLanguage("en");
    });
  }, 30_000);

  it("keeps proper pack names verbatim while translating generic ones (F36)", async () => {
    renderSection([HOOPA], [HOOPA]);
    await act(async () => {
      await loadAcquisition();
    });
    await act(async () => {
      await i18n.changeLanguage("ja");
    });
    expect(screen.getByTestId("deck-missing-section").textContent).toContain("パック: Ruler of the Skies");
  }, 30_000);

  it("sends nothing anywhere: no transport call during render or collection updates", async () => {
    const transportCalls: string[] = [];
    vi.spyOn(window, "fetch").mockImplementation((input) => {
      transportCalls.push(String(input));
      throw new Error("transport must not be used");
    });
    const send = "sendBeacon" in navigator ? vi.spyOn(navigator, "sendBeacon").mockImplementation(() => true) : null;
    const first = renderSection([CHARMANDER], [CHARMANDER]);
    await waitFor(() => expect(first.getByTestId("deck-missing-section")).toBeTruthy());
    assertNoTransportDom(first.getByTestId("deck-missing-section"));
    // an update through the same provider must stay inside the app too
    first.unmount();
    const second = renderSection([CHARMANDER], [CHARMANDER_ALT]);
    await waitFor(() => expect(second.getByTestId("deck-missing-section")).toBeTruthy());
    assertNoTransportDom(second.getByTestId("deck-missing-section"));
    expect(transportCalls).toHaveLength(0);
    if (send) expect(send).not.toHaveBeenCalled();
  }, 30_000);

  it("labels no swap without marks: an empty map is not an ownership claim", () => {
    renderTag([], [CHARMANDER]);
    expect(screen.queryByTestId("swap-collection-tag")).toBeNull();
  });

  it("stays unlabelled while the marks still leave the required copies", () => {
    // one mark leaves one available copy, which satisfies the requirement
    renderTag([CHARMANDER], [CHARMANDER]);
    expect(screen.queryByTestId("swap-collection-tag")).toBeNull();
  });

  it("warns when the marks exceed the available copies", () => {
    // two marks leave zero copies: a genuinely insufficient control
    renderTag([CHARMANDER, CHARMANDER], [CHARMANDER]);
    const tag = screen.getByTestId("swap-collection-tag");
    expect(tag.textContent).toContain("added card marked missing ×1");
  });

  it("warns when a single mark blocks a two-copy requirement", () => {
    renderTag([CHARMANDER], [CHARMANDER, CHARMANDER]);
    const tag = screen.getByTestId("swap-collection-tag");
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
