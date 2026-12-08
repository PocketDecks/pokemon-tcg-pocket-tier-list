import { describe, expect, it } from "vitest";
import { panelPosition, resolvePlacement } from "../preview-position";

const viewport = { width: 1280, height: 800 };
const panel = { width: 336, height: 470 };

describe("placement decision", () => {
  it("records the beside mode when the clamped vertical placement covers the anchor", () => {
    // the 667x280 case: the eye sits mid-viewport and the frame fits neither
    // vertical side, so the panel shifts beside it and pins its document top
    const anchor = { top: 131.7, bottom: 148.4, left: 241, right: 249.9 };
    const result = resolvePlacement(
      null,
      anchor,
      { width: 667, height: 280, scrollY: 5740 },
      { width: 156.33, height: 213.58 },
      6
    );
    expect(result.decision.mode).toBe("beside");
    expect(result.decision.besideDocTop).toBeCloseTo(result.placement.top + 5740, 3);
  });

  it("keeps the beside placement's pinned document top across a scroll", () => {
    const anchor = { top: 131.7, bottom: 148.4, left: 241, right: 249.9 };
    const first = resolvePlacement(
      null,
      anchor,
      { width: 667, height: 280, scrollY: 5740 },
      { width: 156.33, height: 213.58 },
      6
    );
    // the page scrolls 300 px and the pending box turns into the loaded box:
    // the stored decision holds, so the loaded frame keeps its document top
    // the same anchor seen 300 px higher: its document position is unchanged
    const again = resolvePlacement(
      first.decision,
      { top: anchor.top + 300, bottom: anchor.bottom + 300, left: anchor.left, right: anchor.right },
      { width: 667, height: 280, scrollY: 5440 },
      { width: 150.5, height: 207.58 },
      6
    );
    expect(again.decision.mode).toBe("beside");
    expect(again.decision.besideDocTop).toBeCloseTo(first.decision.besideDocTop, 3);
    // the pinned document top rides with the article: the viewport top moves
    expect(again.placement.top + 5440).toBeCloseTo(first.placement.top + 5740, 3);
  });

  it("keeps the above placement's edge nearest the eye when the frame grows", () => {
    const anchor = { top: 700, bottom: 716, left: 500 };
    const first = resolvePlacement(
      null,
      anchor,
      { width: 1280, height: 800, scrollY: 2403.609375 },
      { width: 214.44, height: 297.02 },
      6
    );
    expect(first.decision.mode).toBe("above");
    // the loaded frame is shorter than the pending box: the bottom edge stays
    // one gap over the anchor, so the frame grew away from the eye
    const grown = resolvePlacement(
      first.decision,
      anchor,
      { width: 1280, height: 800, scrollY: 2403.609375 },
      { width: 212.44, height: 285.02 },
      6
    );
    expect(grown.decision.mode).toBe("above");
    // the document bottom stays one gap over the anchor's document top
    expect(grown.placement.top + 2403.609375 + 285.02).toBeCloseTo(3103.609375 - 6, 3);
  });

  it("re-pins the below placement one gap under the anchor across a scroll", () => {
    const first = resolvePlacement(
      null,
      { top: 414.266, bottom: 430.922, left: 517.05, right: 533.71 },
      { width: 1280, height: 800, scrollY: 2712 },
      { width: 212.44, height: 285.02 },
      6
    );
    expect(first.decision.mode).toBe("below");
    expect(first.placement.top).toBeCloseTo(436.922, 3);
    // the page scrolls 300 px: the below re-pin lands on the same document top
    const again = resolvePlacement(
      first.decision,
      { top: 714.266, bottom: 730.922, left: 517.05, right: 533.71 },
      { width: 1280, height: 800, scrollY: 2412 },
      { width: 212.44, height: 285.02 },
      6
    );
    expect(again.decision.mode).toBe("below");
    expect(again.placement.top + 2412).toBeCloseTo(first.placement.top + 2712, 3);
  });

  it("resolves fresh when the viewport changes or the trigger moves", () => {
    const anchor = { top: 280, bottom: 300, left: 500 };
    const first = resolvePlacement(
      null,
      anchor,
      { width: 1280, height: 800, scrollY: 0 },
      { width: 212.44, height: 285.02 },
      6
    );
    const resized = resolvePlacement(
      first.decision,
      anchor,
      { width: 320, height: 568, scrollY: 0 },
      { width: 212.44, height: 285.02 },
      6
    );
    expect(resized.unchanged).toBe(false);
    const moved = resolvePlacement(
      first.decision,
      { top: 480, bottom: 500, left: 500 },
      { width: 1280, height: 800, scrollY: 0 },
      { width: 212.44, height: 285.02 },
      6
    );
    expect(moved.unchanged).toBe(false);
  });

  it("recomputes the beside shift's coordinates when the viewport widens", () => {
    // the 320x340 beside narrows to the side room; widening the viewport must
    // recompute the shifted left so the frame clears the anchor horizontally
    const anchor = { top: 161.39, bottom: 178.05, left: 188.78, right: 208.44 };
    const first = resolvePlacement(
      null,
      anchor,
      { width: 320, height: 340, scrollY: 5988 },
      { width: 212.44, height: 285.02 },
      6
    );
    expect(first.decision.mode).toBe("beside");
    expect(first.placement.maxWidthCap).toBe(174.78);
    // the narrowed frame clears the anchor rectangle horizontally
    expect(first.placement.left + first.placement.width).toBeLessThanOrEqual(anchor.left - 6 + 0.01);
    const widened = resolvePlacement(
      first.decision,
      anchor,
      { width: 667, height: 340, scrollY: 5988 },
      { width: 212.44, height: 285.02 },
      6
    );
    expect(widened.unchanged).toBe(false);
    // the shift is recomputed for the wider viewport: the full frame fits the
    // anchor's right with no cap
    expect(widened.placement.left).toBeCloseTo(214.44, 2);
    expect(widened.placement.maxWidthCap).toBeUndefined();
    expect(widened.placement.left).toBeGreaterThanOrEqual(anchor.right + 6 - 0.01);
  });

  it("recomputes the below placement's coordinates after the trigger moves", () => {
    const first = resolvePlacement(
      null,
      { top: 414.266, bottom: 430.922, left: 517.05, right: 533.71 },
      { width: 1280, height: 800, scrollY: 2712 },
      { width: 212.44, height: 285.02 },
      6
    );
    expect(first.decision.mode).toBe("below");
    expect(first.placement.top).toBeCloseTo(436.922, 3);
    // the trigger moves 60 px down in the document: the fresh choice
    // recomputes the coordinates against the new anchor position
    const moved = resolvePlacement(
      first.decision,
      { top: 474.266, bottom: 490.922, left: 517.05, right: 533.71 },
      { width: 1280, height: 800, scrollY: 2712 },
      { width: 212.44, height: 285.02 },
      6
    );
    expect(moved.unchanged).toBe(false);
    expect(moved.placement.top).toBeCloseTo(496.922, 3);
    expect(moved.decision.anchorDocTop).toBeCloseTo(474.266 + 2712, 3);
  });
});

  describe("beside room gain", () => {
  it("demotes the beside placement to the fitting side when the trigger gains room", () => {
    // the 320x400 beside holds while neither vertical side fits the frame;
    // scrolling the trigger down until the above side fits must hand the
    // placement over to the fresh choice: uncapped, wholly above with the gap
    const anchor = { top: 161.39, bottom: 178.05, left: 188.78, right: 208.44 };
    const held = resolvePlacement(
      null,
      anchor,
      { width: 320, height: 400, scrollY: 6144 },
      { width: 174.78, height: 241.45 },
      6
    );
    expect(held.decision.mode).toBe("beside");
    const scrolled = resolvePlacement(
      held.decision,
      { top: 353.39, bottom: 370.05, left: 188.78, right: 208.44 },
      { width: 320, height: 400, scrollY: 5952 },
      { width: 174.78, height: 241.45 },
      6
    );
    expect(scrolled.unchanged).toBe(false);
    expect(scrolled.decision.mode).toBe("above");
    expect(scrolled.placement.maxWidthCap).toBeUndefined();
    expect(scrolled.placement.top + 241.45).toBeLessThanOrEqual(353.39 - 6 + 0.01);
  });

  it("judges the beside against the grown box the cap would clear into", () => {
    // 320x400 with the trigger at 271.39: the capped frame fits above, but
    // the box the cleared cap realizes (283.61 tall) fits neither side, so
    // the beside must hold instead of demoting onto a fit it cannot keep
    const anchor = { top: 271.39, bottom: 288.05, left: 188.78, right: 208.44 };
    const held = resolvePlacement(
      null,
      anchor,
      { width: 320, height: 400, scrollY: 6031 },
      { width: 174.78, height: 241.45 },
      6,
      { width: 205, height: 283.61 }
    );
    expect(held.decision.mode).toBe("beside");
    // the eye stays clear: the frame neither reaches it vertically nor
    // overlaps it horizontally
    expect(held.placement.top + 241.45).toBeLessThanOrEqual(271.39);
    expect(held.placement.left + held.placement.width).toBeLessThanOrEqual(191.78);
  });

  it("places the demoted above against the grown box so the gap is real", () => {
    // the same viewport with the trigger at 300.39: the grown box fits above,
    // so the placement is computed from it — the realized gap is the intended
    // 6 px and the grown frame cannot cover the eye after it settles
    const anchor = { top: 300.39, bottom: 317.05, left: 188.78, right: 208.44 };
    const demoted = resolvePlacement(
      null,
      anchor,
      { width: 320, height: 400, scrollY: 6002 },
      { width: 174.78, height: 241.45 },
      6,
      { width: 205, height: 283.61 }
    );
    expect(demoted.decision.mode).toBe("above");
    expect(demoted.placement.maxWidthCap).toBeUndefined();
    expect(demoted.placement.top).toBeCloseTo(300.39 - 6 - 283.61, 3);
    expect(demoted.placement.top + 283.61).toBeLessThanOrEqual(300.39 - 6 + 0.01);
  });

  it("re-judges a stored beside decision against the grown box it would clear into", () => {
    // the stored decision came from the capped pending frame at this exact
    // geometry; the loaded frame grows into the box the cleared cap realizes,
    // so the stored side must be re-judged against that grown height: at
    // 200.39 the grown frame fits neither side and the beside holds
    const anchor = { top: 200.39, bottom: 217.05, left: 188.78, right: 208.44 };
    const held = resolvePlacement(
      null,
      anchor,
      { width: 320, height: 400, scrollY: 6031 },
      { width: 174.78, height: 204.79 },
      6
    );
    expect(held.decision.mode).toBe("beside");
    const rejudged = resolvePlacement(
      held.decision,
      anchor,
      { width: 320, height: 400, scrollY: 6031 },
      { width: 174.78, height: 241.45 },
      6,
      { width: 205, height: 283.61 }
    );
    expect(rejudged.decision.mode).toBe("beside");
    // the eye stays clear: the held frame is shifted clear of it horizontally
    expect(rejudged.placement.left + rejudged.placement.width).toBeLessThanOrEqual(191.78);
  });

  it("keeps a stored beside decision when a producible growth still fits neither side", () => {
    // The component only sends a growth taller than the frame it replaces, so
    // a grown box can never fit a vertical side that the capped one missed.
    // The stored beside therefore holds instead of demoting to an above
    // placement that would cover the eye — the same geometry, only the panel
    // height changes, so the stored decision is what is being re-judged.
    const anchor = { top: 271.39, bottom: 288.05, left: 188.78, right: 208.44 };
    const held = resolvePlacement(
      null,
      anchor,
      { width: 320, height: 400, scrollY: 6002 },
      { width: 174.78, height: 283.61 },
      6
    );
    expect(held.decision.mode).toBe("beside");
    const rejudged = resolvePlacement(
      held.decision,
      anchor,
      { width: 320, height: 400, scrollY: 6002 },
      { width: 174.78, height: 241.45 },
      6,
      { width: 205, height: 283.61 }
    );
    expect(rejudged.decision.mode).toBe("beside");
    expect(rejudged.unchanged).toBe(true);
  });
});

describe("panel position", () => {
  it("drops the panel below the anchor when it fits, keeping the full panel width", () => {
    const placement = panelPosition({ top: 280, bottom: 300, left: 500 }, viewport, panel);
    expect(placement).toEqual({ left: 500, top: 306, width: 336 });
  });

  it("flips the panel above the anchor near the bottom edge", () => {
    const placement = panelPosition({ top: 700, bottom: 716, left: 500 }, viewport, panel);
    expect(placement.top).toBe(700 - 6 - 470);
  });

  it("clamps the panel inside the left edge and clears the trigger sideways", () => {
    const placement = panelPosition({ top: 300, bottom: 320, left: 3, right: 3 }, viewport, panel);
    // the clamped box would cover the trigger, so it shifts beside it and
    // stays inside the right edge
    expect(placement.left).toBe(9);
    expect(placement.left + placement.width).toBeLessThanOrEqual(viewport.width - 8);
  });

  it("clamps the panel inside the right edge and clears the trigger sideways", () => {
    const placement = panelPosition({ top: 300, bottom: 320, left: 1270 }, viewport, panel);
    // the clamped box would cover the trigger, so it shifts to its left
    expect(placement.left).toBe(928);
  });

  it("narrows the panel to the wider side when neither side fits, keeping the trigger clear", () => {
    // QA's 320x568 case: the trigger sits mid-right and the full panel fits
    // neither side, so the panel narrows to the left room and hugs the inset
    const placement = panelPosition(
      { top: 275.39, bottom: 292.05, left: 188.78, right: 208.44 },
      { width: 320, height: 568 },
      { width: 212.44, height: 285.02 }
    );
    expect(placement.maxWidthCap).toBe(174.78);
    expect(placement.width).toBe(174.78);
    expect(placement.left).toBe(8);
    // the trigger's own x-range stays clear of the placed panel
    expect(placement.left + placement.width).toBeLessThanOrEqual(188.78 - 6 + 0.01);
  });

  it("shifts beside the trigger on a short viewport so the eye stays hit-testable", () => {
    // QA's 667x280 case: the clamped panel covers the eye's centre unless it
    // moves to the eye's side
    const placement = panelPosition(
      { top: 131.5, bottom: 148.1, left: 244.9, right: 261.6 },
      { width: 667, height: 280 },
      { width: 150.5, height: 207.578125 }
    );
    expect(placement.top).toBe(8);
    expect(placement.left).toBe(267.6);
    // the eye's own x-range stays clear of the placed panel
    expect(placement.left).toBeGreaterThan(261.6);
  });

  it("clamps the panel below the top edge when flipped above", () => {
    const placement = panelPosition({ top: 12, bottom: 24, left: 500 }, viewport, { width: 336, height: 900 });
    expect(placement.top).toBe(8);
  });

  it("clamps the top edge and keeps the width for an oversized panel", () => {
    const placement = panelPosition({ top: 100, bottom: 120, left: 500 }, { width: 667, height: 375 }, {
      width: 336,
      height: 900,
    });
    expect(placement.top).toBe(8);
    expect(placement.width).toBe(336);
  });

  it("keeps the panel width when the viewport fits it and shrinks it when it does not", () => {
    const fits = panelPosition({ top: 100, bottom: 120, left: 0 }, { width: 667, height: 375 }, panel);
    expect(fits.width).toBe(336);
    const shrunk = panelPosition({ top: 100, bottom: 120, left: 0 }, { width: 320, height: 568 }, panel);
    expect(shrunk.width).toBe(320 - 16);
    expect(shrunk.width).toBeLessThan(panel.width);
    const landscapePhone = panelPosition(
      { top: 100, bottom: 120, left: 0 },
      { width: 667, height: 375 },
      { width: 720, height: 470 }
    );
    expect(landscapePhone.width).toBe(667 - 16);
  });
});

describe("the growth row separates a beside placement from a short panel parked above", () => {
  // the browser row's own settled geometry at 320x400: the eye near the bottom
  // edge, the capped frame short enough to fit above it, the grown frame too
  // tall to. A row that cannot tell these apart passes on a panel parked above
  // the eye that is inset, reachable and still the wrong side.
  const anchor = { top: 260.390625, bottom: 277.046875, left: 191.78125, right: 208.4375 };
  const viewport320 = { width: 320, height: 400, scrollY: 0 };
  const capped = { width: 174.78125, height: 241.453125 };
  const grown = { width: 182.78125, height: 252.625 };
  const roomAbove = anchor.top - 8 - 6;

  it("places the capped frame above, which is why the capped size alone cannot judge the case", () => {
    expect(capped.height).toBeLessThanOrEqual(roomAbove);
    expect(resolvePlacement(null, anchor, viewport320, capped, 6).decision.mode).toBe("above");
  });

  it("resolves beside once the grown frame is judged", () => {
    expect(grown.height).toBeGreaterThan(roomAbove);
    expect(resolvePlacement(null, anchor, viewport320, capped, 6, grown).decision.mode).toBe("beside");
  });
});
