export interface PanelRect {
  top: number;
  bottom: number;
  left: number;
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
 * inside the visible viewport on every side. Coordinates are viewport-fixed;
 * width is the clamped panel width the caller must apply. */
export const panelPosition = (
  anchor: PanelRect,
  viewport: { width: number; height: number },
  panel: PanelSize,
  gap = 6
): Placement => {
  const margin = 8;
  const width = Math.min(panel.width, viewport.width - margin * 2);
  const height = Math.min(panel.height, viewport.height - margin * 2);
  const left = Math.max(margin, Math.min(anchor.left, viewport.width - margin - width));
  const fitsBelow = anchor.bottom + gap + height <= viewport.height - margin;
  const rawTop = fitsBelow ? anchor.bottom + gap : anchor.top - gap - height;
  const top = Math.max(margin, Math.min(rawTop, viewport.height - margin - height));
  return { left, top, width };
};
