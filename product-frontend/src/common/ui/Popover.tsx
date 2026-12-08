'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './Popover.module.css';
import type { PopoverAlign } from './popoverPosition';
import { usePopoverPanelPosition } from './usePopoverPanelPosition';

export interface PopoverProps {
  /** Content of the trigger button. */
  trigger: React.ReactNode;
  /** Accessible name of the trigger when it only shows an icon. */
  triggerLabel?: string;
  triggerClassName?: string;
  align?: PopoverAlign;
  /** Opens or closes from outside (e.g. a keyboard shortcut). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
  panelClassName?: string;
}

/**
 * Where the open panel is mounted. Inside a modal it stays in the dialog so the focus trap
 * keeps working; anywhere else it goes to <body> so no `overflow` or stacking context clips it.
 */
function findPanelHost(trigger: HTMLElement | null): HTMLElement {
  return trigger?.closest<HTMLElement>('[role="dialog"]') ?? document.body;
}

/** A floating panel anchored to its button; closes with Escape or a click outside. */
export function Popover({
  trigger,
  triggerLabel,
  triggerClassName,
  align = 'end',
  open: controlledOpen,
  onOpenChange,
  children,
  panelClassName,
}: PopoverProps) {
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const [panelHost, setPanelHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setPanelHost(findPanelHost(rootRef.current));
  }, []);

  const setOpen = useCallback(
    (next: boolean) => {
      setInnerOpen(next);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );
  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, [setOpen]);

  // No focus jump here: the person is scrolling away from the trigger.
  usePopoverPanelPosition(open && panelHost !== null, triggerRef, panelRef, align, () =>
    setOpen(false),
  );

  useEffect(() => {
    if (!open || !panelHost) return undefined;
    panelRef.current
      ?.querySelector<HTMLElement>('input, textarea, button:not(:disabled), [href], select')
      ?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open, close, setOpen, panelHost]);

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        ref={triggerRef}
        type="button"
        className={triggerClassName ?? styles.trigger}
        aria-label={triggerLabel}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}
      >
        {trigger}
      </button>
      {open &&
        panelHost &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            className={[styles.panel, panelClassName ?? ''].filter(Boolean).join(' ')}
          >
            {typeof children === 'function' ? children(close) : children}
          </div>,
          panelHost,
        )}
    </div>
  );
}

export interface MenuItem {
  label: string;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export interface MenuButtonProps {
  label: string;
  icon: React.ReactNode;
  items: readonly MenuItem[];
  triggerClassName?: string;
}

/** The «⋮» menu of a header bar: secondary actions in a popover list. */
export function MenuButton({ label, icon, items, triggerClassName }: MenuButtonProps) {
  return (
    <Popover trigger={icon} triggerLabel={label} triggerClassName={triggerClassName}>
      {close => (
        <ul role="menu" aria-label={label} className={styles.menu}>
          {items.map(item => (
            <li key={item.label} role="none">
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                className={[styles.menuItem, item.danger ? styles.danger : '']
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Popover>
  );
}
