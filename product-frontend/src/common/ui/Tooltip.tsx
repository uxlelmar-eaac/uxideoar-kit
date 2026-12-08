'use client';

import React, { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './Tooltip.module.css';

export type TooltipSide = 'top' | 'bottom' | 'start' | 'end';

const GAP = 10;

function bubblePosition(rect: DOMRect, side: TooltipSide): React.CSSProperties {
  switch (side) {
    case 'end':
      return { top: rect.top + rect.height / 2, left: rect.right + GAP, transform: 'translateY(-50%)' };
    case 'start':
      return { top: rect.top + rect.height / 2, left: rect.left - GAP, transform: 'translate(-100%, -50%)' };
    case 'bottom':
      return { top: rect.bottom + GAP, left: rect.left + rect.width / 2, transform: 'translateX(-50%)' };
    default:
      return { top: rect.top - GAP, left: rect.left + rect.width / 2, transform: 'translate(-50%, -100%)' };
  }
}

export interface TooltipBubbleProps {
  id?: string;
  label: React.ReactNode;
  description?: React.ReactNode;
  /** Bounding box of the trigger, in viewport coordinates. */
  rect: DOMRect;
  side?: TooltipSide;
}

/** The floating bubble alone, rendered in a portal so no `overflow` ancestor clips it. */
export function TooltipBubble({ id, label, description, rect, side = 'top' }: TooltipBubbleProps) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div id={id} role="tooltip" className={styles.tooltip} style={bubblePosition(rect, side)}>
      <span className={styles.label}>{label}</span>
      {description && <span className={styles.description}>{description}</span>}
    </div>,
    document.body,
  );
}

type TriggerProps = {
  'aria-describedby'?: string;
  onMouseEnter?: React.MouseEventHandler;
  onMouseLeave?: React.MouseEventHandler;
  onFocus?: React.FocusEventHandler;
  onBlur?: React.FocusEventHandler;
};

export interface TooltipProps {
  label: React.ReactNode;
  description?: React.ReactNode;
  side?: TooltipSide;
  /** A single focusable element; it receives `aria-describedby`. */
  children: React.ReactElement<TriggerProps>;
}

/** Shows a short hint on hover and keyboard focus; Escape is handled by blurring the trigger. */
export function Tooltip({ label, description, side = 'top', children }: TooltipProps) {
  const id = useId();
  const [rect, setRect] = useState<DOMRect | null>(null);
  const show = (event: React.SyntheticEvent) => setRect((event.currentTarget as HTMLElement).getBoundingClientRect());
  const hide = () => setRect(null);
  const props = children.props;

  return (
    <>
      {React.cloneElement(children, {
        'aria-describedby': rect ? id : props['aria-describedby'],
        onMouseEnter: event => {
          props.onMouseEnter?.(event);
          show(event);
        },
        onMouseLeave: event => {
          props.onMouseLeave?.(event);
          hide();
        },
        onFocus: event => {
          props.onFocus?.(event);
          show(event);
        },
        onBlur: event => {
          props.onBlur?.(event);
          hide();
        },
      })}
      {rect && <TooltipBubble id={id} label={label} description={description} rect={rect} side={side} />}
    </>
  );
}
