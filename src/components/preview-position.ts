export interface PanelRect {
  top: number;
  bottom: number;
  left: number;
  /** The anchor's right edge when the caller knows the trigger's width; the
   * side-shift uses it to keep the control clear of the panel. */
  right?: number;
}

export interface PanelSize {
  width: number;
  height: number;
}

export interface Placement {
  left: number;
  top: number;
  width: number;
  /** Set only when the placement narrowed the panel so it can sit beside its
   * trigger: the caller must cap the panel's max-width with this value and
   * clear it again whenever the placement no longer shifts. */
  maxWidthCap?: number;
}

export interface ViewportState {
  width: number;
  height: number;
  scrollY: number;
}

export interface PlacementDecision {
  mode: "below" | "above" | "beside";
  vw: number;
  vh: number;
  anchorDocTop: number;
  /** The beside mode pins the panel's placed document top: its vertical room
   * is viewport-bound rather than anchor-bound, so the placed position rides
   * with the article until the geometry changes. */
  besideDocTop: number;
  /** The placed panel size this decision was made for: a state flip that
   * changes the frame's size re-derives the beside geometry for the new
   * frame instead of keeping the old coordinates. */
  sw: number;
  sh: number;
}

/** The viewport-frame placement for a side that is already decided: below
 * keeps its top edge one gap under the anchor, above keeps its bottom edge
 * one gap over the anchor so a growing frame grows away from the eye, and
 * beside shifts sideways past the anchor's right edge — narrowing to the side
 * room when neither side fits the whole panel — while clamping its top inside
 * the viewport. */
const placeWithMode = (
  mode: PlacementDecision["mode"],
  anchor: PanelRect,
  viewport: { width: number; height: number },
  panel: PanelSize,
  gap = 6
): Placement => {
  const margin = 8;
  const minimum = 120; // 12rem at the site's 10px root: the card stays readable
  let width = Math.min(panel.width, viewport.width - margin * 2);
  const height = Math.min(panel.height, viewport.height - margin * 2);
  let left = Math.max(margin, Math.min(anchor.left, viewport.width - margin - width));
  let maxWidthCap: number | undefined;
  if (mode === "beside") {
    const anchorRight = anchor.right ?? anchor.left;
    const rightSpace = viewport.width - margin - (anchorRight + gap);
    const leftSpace = anchor.left - gap - margin;
    if (rightSpace >= width) left = anchorRight + gap;
    else if (leftSpace >= width) left = anchor.left - gap - width;
    else {
      // neither side fits the full panel: the card narrows to the wider side
      // so the trigger stays visible and hit-testable
      const sideRoom = Math.max(rightSpace, leftSpace);
      if (sideRoom >= minimum) {
        width = sideRoom;
        maxWidthCap = width;
        left = rightSpace >= leftSpace ? anchorRight + gap : anchor.left - gap - width;
      }
    }
    const rawTop = anchor.top - gap - height;
    return {
      left,
      top: Math.max(margin, Math.min(rawTop, viewport.height - margin - height)),
      width,
      maxWidthCap,
    };
  }
  return {
    left,
    top: mode === "below" ? anchor.bottom + gap : anchor.top - gap - height,
    width,
    maxWidthCap,
  };
};

/** One home for the re-placement rules. A placement without a stored decision,
 * a changed viewport or a moved trigger resolves fresh: `panelPosition` picks
 * the side from the viewport — below the anchor when it fits, above it when
 * the anchor sits near the bottom edge, and the beside shift when the clamped
 * vertical placement would cover the anchor itself. Every other re-placement
 * keeps the stored decision in document coordinates instead of re-choosing
 * the side against the current scroll offset, which would drag the panel
 * relative to its article or flip it to the other side while the trigger is
 * offscreen: below re-pins its top edge one gap under the anchor, above
 * re-pins its bottom edge one gap over the anchor so a growing frame grows
 * away from the eye, and beside keeps the pinned document top. The beside
 * mode is the fallback: it held because no vertical side fit the frame when
 * it was placed, so while the trigger is visible the sides are re-judged and
 * a side that now fits demotes the beside placement to the fresh choice. */
export const resolvePlacement = (
  prev: PlacementDecision | null,
  anchor: PanelRect,
  viewport: ViewportState,
  panel: PanelSize,
  gap = 6
): { placement: Placement; decision: PlacementDecision; unchanged: boolean } => {
  const margin = 8;
  const anchorDocTop = anchor.top + viewport.scrollY;
  const anchorVisible = anchor.top < viewport.height && anchor.bottom > 0;
  const sameGeometry =
    !!prev &&
    prev.vw === viewport.width &&
    prev.vh === viewport.height &&
    Math.abs(prev.anchorDocTop - anchorDocTop) <= 0.01;
  const sameSize =
    !!prev &&
    Math.abs(prev.sw - panel.width) <= 0.01 &&
    Math.abs(prev.sh - panel.height) <= 0.01;
  const height = Math.min(panel.height, viewport.height - margin * 2);
  // the beside mode is the fallback: it held because no vertical side fit the
  // frame when it was placed, so while the trigger is visible the sides are
  // re-judged against the frame's current size and the trigger's current
  // position, and a side that now fits demotes the beside placement
  const fitsBelowNow = anchor.bottom + gap + height <= viewport.height - margin;
  const fitsAboveNow = anchor.top - gap - height >= margin;
  const besideDemoted =
    !!prev && prev.mode === "beside" && anchorVisible && (fitsBelowNow || fitsAboveNow);
  if (prev && (!anchorVisible || sameGeometry) && !besideDemoted) {
    const mode = prev.mode;
    const docTop =
      mode === "below"
        ? anchor.bottom + viewport.scrollY + gap
        : mode === "above"
          ? anchorDocTop - gap - height
          : prev.besideDocTop;
    const placement = placeWithMode(mode, anchor, viewport, panel, gap);
    const frameTop = docTop - viewport.scrollY;
    // a beside frame that would overlap the trigger's rectangle cannot keep
    // the stored side: the placement resolves fresh from the viewport
    const coversAnchor =
      mode === "beside" &&
      anchorVisible &&
      placement.left < (anchor.right ?? anchor.left) &&
      placement.left + placement.width > anchor.left &&
      frameTop < anchor.bottom &&
      frameTop + height > anchor.top;
    if (!coversAnchor) {
      return {
        placement: { ...placement, top: frameTop },
        decision:
          prev.besideDocTop === docTop && sameSize
            ? prev
            : { ...prev, besideDocTop: docTop, sw: panel.width, sh: panel.height },
        unchanged: true,
      };
    }
  }
  const placement = panelPosition(
    anchor,
    { width: viewport.width, height: viewport.height },
    panel,
    gap
  );
  const coversAnchor = placement.top < anchor.bottom && placement.top + height > anchor.top;
  const mode: PlacementDecision["mode"] = coversAnchor
    ? "beside"
    : Math.abs(placement.top - (anchor.bottom + gap)) <= 0.01
      ? "below"
      : "above";
  return {
    placement,
    decision: {
      mode,
      vw: viewport.width,
      vh: viewport.height,
      anchorDocTop,
      besideDocTop: placement.top + viewport.scrollY,
      sw: panel.width,
      sh: panel.height,
    },
    unchanged: false,
  };
};

/** Places the floating panel near its anchor: below the anchor when the whole
 * panel fits, above it when the anchor sits near the bottom edge, and clamped
 * inside the visible viewport on every side. When the clamped vertical
 * placement would cover the anchor itself and the panel fits beside it, the
 * placement shifts sideways so the anchor control stays visible and
 * hit-testable. Coordinates are viewport-fixed; width is the clamped panel
 * width the caller must apply. */
export const panelPosition = (
  anchor: PanelRect,
  viewport: { width: number; height: number },
  panel: PanelSize,
  gap = 6
): Placement => {
  const margin = 8;
  const minimum = 120; // 12rem at the site's 10px root: the card stays readable
  let width = Math.min(panel.width, viewport.width - margin * 2);
  const height = Math.min(panel.height, viewport.height - margin * 2);
  let left = Math.max(margin, Math.min(anchor.left, viewport.width - margin - width));
  const fitsBelow = anchor.bottom + gap + height <= viewport.height - margin;
  const rawTop = fitsBelow ? anchor.bottom + gap : anchor.top - gap - height;
  const top = Math.max(margin, Math.min(rawTop, viewport.height - margin - height));
  const coversAnchor = top < anchor.bottom && top + height > anchor.top;
  let maxWidthCap: number | undefined;
  if (coversAnchor) {
    const anchorRight = anchor.right ?? anchor.left;
    const rightSpace = viewport.width - margin - (anchorRight + gap);
    const leftSpace = anchor.left - gap - margin;
    if (rightSpace >= width) left = anchorRight + gap;
    else if (leftSpace >= width) left = anchor.left - gap - width;
    else {
      // neither side fits the full panel: the card narrows to the wider side
      // so the trigger stays visible and hit-testable
      const sideRoom = Math.max(rightSpace, leftSpace);
      if (sideRoom >= minimum) {
        width = sideRoom;
        maxWidthCap = width;
        left = rightSpace >= leftSpace ? anchorRight + gap : anchor.left - gap - width;
      }
    }
  }
  return { left, top, width, maxWidthCap };
};
