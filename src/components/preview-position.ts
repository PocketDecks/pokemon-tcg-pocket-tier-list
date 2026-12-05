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
}

/** One home for the re-placement rules. A placement without a stored decision,
 * a changed viewport or a moved trigger resolves fresh: `panelPosition` picks
 * the side from the viewport — below the anchor when it fits, above it when
 * the anchor sits near the bottom edge, and the beside shift when the clamped
 * vertical placement would cover the anchor itself. A re-placement with
 * unchanged geometry keeps the stored decision instead of re-choosing the side
 * against the current scroll offset, which would drag the panel relative to
 * its article: below re-pins its top edge one gap under the anchor, above
 * re-pins its bottom edge one gap over the anchor so a growing frame grows
 * away from the eye, and beside keeps the pinned document top. */
export const resolvePlacement = (
  prev: PlacementDecision | null,
  anchor: PanelRect,
  viewport: ViewportState,
  panel: PanelSize,
  gap = 6
): { placement: Placement; decision: PlacementDecision; unchanged: boolean } => {
  const margin = 8;
  const anchorDocTop = anchor.top + viewport.scrollY;
  const unchanged =
    !!prev &&
    prev.vw === viewport.width &&
    prev.vh === viewport.height &&
    Math.abs(prev.anchorDocTop - anchorDocTop) <= 0.01;
  const placement = panelPosition(
    anchor,
    { width: viewport.width, height: viewport.height },
    panel,
    gap
  );
  const height = Math.min(panel.height, viewport.height - margin * 2);
  if (unchanged && prev) {
    const mode = prev.mode;
    const docTop =
      mode === "below"
        ? anchor.bottom + viewport.scrollY + gap
        : mode === "above"
          ? anchorDocTop - gap - height
          : prev.besideDocTop;
    return {
      placement: { ...placement, top: docTop - viewport.scrollY },
      decision: prev.besideDocTop === docTop ? prev : { ...prev, besideDocTop: docTop },
      unchanged,
    };
  }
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
    },
    unchanged,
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
