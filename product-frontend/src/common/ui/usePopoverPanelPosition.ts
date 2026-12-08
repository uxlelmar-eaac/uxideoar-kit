'use client';

import { type RefObject, useLayoutEffect, useRef } from 'react';
import { type PopoverAlign, placePanel } from './popoverPosition';

const CLIPPING_OVERFLOW = /(auto|scroll|hidden|clip)/;

/**
 * True when the trigger is no longer visible: scrolled out of the viewport or out of any
 * ancestor that clips its content (a scrolling list, the main content area…).
 */
export function isTriggerScrolledOutOfView(trigger: HTMLElement): boolean {
  const triggerBox = trigger.getBoundingClientRect();
  let visibleTop = 0;
  let visibleLeft = 0;
  let visibleBottom = window.innerHeight;
  let visibleRight = window.innerWidth;
  for (
    let ancestor = trigger.parentElement;
    ancestor && ancestor !== document.body;
    ancestor = ancestor.parentElement
  ) {
    const { overflow, overflowX, overflowY } = window.getComputedStyle(ancestor);
    if (!CLIPPING_OVERFLOW.test(`${overflow} ${overflowX} ${overflowY}`)) continue;
    const clipBox = ancestor.getBoundingClientRect();
    visibleTop = Math.max(visibleTop, clipBox.top);
    visibleLeft = Math.max(visibleLeft, clipBox.left);
    visibleBottom = Math.min(visibleBottom, clipBox.bottom);
    visibleRight = Math.min(visibleRight, clipBox.right);
  }
  return (
    triggerBox.bottom <= visibleTop ||
    triggerBox.top >= visibleBottom ||
    triggerBox.right <= visibleLeft ||
    triggerBox.left >= visibleRight
  );
}

/**
 * Keeps an open, `position: fixed` panel next to its trigger while the page scrolls or
 * resizes. It writes the coordinates straight to the panel before paint, so it never flashes.
 * When a scroll hides the trigger, it calls `onTriggerHidden` instead of leaving the panel
 * floating over unrelated content.
 */
export function usePopoverPanelPosition(
  isOpen: boolean,
  triggerRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  align: PopoverAlign,
  onTriggerHidden: () => void,
) {
  const onTriggerHiddenRef = useRef(onTriggerHidden);
  useLayoutEffect(() => {
    onTriggerHiddenRef.current = onTriggerHidden;
  });

  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const panel = panelRef.current;
    const trigger = triggerRef.current;
    if (!panel || !trigger) return undefined;

    const reposition = () => {
      const panelBox = panel.getBoundingClientRect();
      // scrollHeight is the full content height even when max-height caps the panel.
      const borderHeightPx = panel.offsetHeight - panel.clientHeight;
      const naturalHeightPx = panel.scrollHeight
        ? panel.scrollHeight + borderHeightPx
        : panelBox.height;
      const placement = placePanel(
        trigger.getBoundingClientRect(),
        { width: panelBox.width, height: naturalHeightPx },
        align,
        { width: window.innerWidth, height: window.innerHeight },
      );
      panel.style.top = `${placement.top}px`;
      panel.style.left = `${placement.left}px`;
      panel.style.maxHeight = `${placement.maxHeight}px`;
      panel.dataset.side = placement.side;
    };

    const repositionOnOuterScroll = (event: Event) => {
      if (event.target instanceof Node && panel.contains(event.target)) return;
      if (isTriggerScrolledOutOfView(trigger)) {
        onTriggerHiddenRef.current();
        return;
      }
      reposition();
    };

    reposition();
    window.addEventListener('resize', reposition);
    // Capture catches scrolling inside any container, not only the window.
    window.addEventListener('scroll', repositionOnOuterScroll, true);
    const resizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reposition);
    resizeObserver?.observe(panel);
    return () => {
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', repositionOnOuterScroll, true);
      resizeObserver?.disconnect();
    };
  }, [isOpen, triggerRef, panelRef, align]);
}
