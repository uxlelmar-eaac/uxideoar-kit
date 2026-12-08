/** Space kept between the panel and the viewport edges. */
export const VIEWPORT_MARGIN_PX = 8;
/** Space between the trigger and the panel. */
export const TRIGGER_GAP_PX = 8;

export type PopoverAlign = 'start' | 'end';

export interface PanelPlacement {
  top: number;
  left: number;
  maxHeight: number;
  side: 'below' | 'above';
}

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * Where a floating panel goes, in viewport coordinates: below its trigger when it fits
 * (or when below still has more room), above otherwise, and always inside the viewport.
 */
export function placePanel(
  trigger: Box,
  panel: { width: number; height: number },
  align: PopoverAlign,
  viewport: { width: number; height: number },
): PanelPlacement {
  const roomBelowPx = viewport.height - trigger.bottom - TRIGGER_GAP_PX - VIEWPORT_MARGIN_PX;
  const roomAbovePx = trigger.top - TRIGGER_GAP_PX - VIEWPORT_MARGIN_PX;
  const goesBelow = panel.height <= roomBelowPx || roomBelowPx >= roomAbovePx;
  const maxHeight = Math.max(0, goesBelow ? roomBelowPx : roomAbovePx);
  const shownHeight = Math.min(panel.height, maxHeight);
  const top = goesBelow
    ? trigger.bottom + TRIGGER_GAP_PX
    : trigger.top - TRIGGER_GAP_PX - shownHeight;

  const preferredLeft = align === 'end' ? trigger.right - panel.width : trigger.left;
  const maxLeft = viewport.width - panel.width - VIEWPORT_MARGIN_PX;
  const left = Math.max(VIEWPORT_MARGIN_PX, Math.min(preferredLeft, maxLeft));

  return { top, left, maxHeight, side: goesBelow ? 'below' : 'above' };
}
