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
  const width = Math.min(panel.width, viewport.width - margin * 2);
  const height = Math.min(panel.height, viewport.height - margin * 2);
  let left = Math.max(margin, Math.min(anchor.left, viewport.width - margin - width));
  const fitsBelow = anchor.bottom + gap + height <= viewport.height - margin;
  const rawTop = fitsBelow ? anchor.bottom + gap : anchor.top - gap - height;
  const top = Math.max(margin, Math.min(rawTop, viewport.height - margin - height));
  const coversAnchor = top < anchor.bottom && top + height > anchor.top;
  if (coversAnchor) {
    const anchorRight = anchor.right ?? anchor.left;
    const rightRoom = anchorRight + gap + width <= viewport.width - margin;
    const leftRoom = anchor.left - gap - width >= margin;
    if (rightRoom) left = anchorRight + gap;
    else if (leftRoom) left = anchor.left - gap - width;
  }
  return { left, top, width };
};
