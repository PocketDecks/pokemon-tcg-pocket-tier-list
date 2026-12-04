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
