'use client';

import React from 'react';
import { Modal, type ModalProps } from './Modal';
import styles from './Drawer.module.css';

export interface DrawerProps extends Omit<ModalProps, 'size' | 'overlayClassName' | 'dialogClassName'> {
  /** Side the panel slides in from; `end` is the right side in left-to-right layouts. */
  side?: 'start' | 'end';
  size?: 'sm' | 'md';
}

/**
 * Side panel (for example the studio's advanced options on mobile). It is a
 * `Modal` docked to one edge, so it keeps the focus trap, Escape and focus return.
 */
export function Drawer({ side = 'end', size = 'md', closeLabel = 'Cerrar panel', ...rest }: DrawerProps) {
  return (
    <Modal
      {...rest}
      closeLabel={closeLabel}
      overlayClassName={[styles.overlay, styles[side]].join(' ')}
      dialogClassName={[styles.panel, styles[`panel-${side}`], styles[`width-${size}`]].join(' ')}
    />
  );
}
