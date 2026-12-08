'use client';

import React, { useMemo } from 'react';
import tooltipStyles from '../styles/SidebarClient.tooltip.module.css';
import type { SidebarPosition } from './SidebarAdmin.types';

export interface SidebarTooltipState {
  label: string;
  description?: string;
  rect: DOMRect;
}

interface SidebarTooltipProps {
  tooltip: SidebarTooltipState;
  position: SidebarPosition;
}

/**
 * Tooltip flotante del riel/franja.
 *
 * Se renderiza FUERA del `<aside>` para que el `overflow` de la sidebar no lo
 * recorte; de ahí que viva en su propia pieza (R-19: `SidebarAdmin.tsx` bajo
 * 350 líneas).
 */
export function SidebarTooltip({ tooltip, position }: SidebarTooltipProps) {
  const style = useMemo((): React.CSSProperties | undefined => {
    const { rect } = tooltip;
    const gap = 10;
    switch (position) {
      case 'left':
        return {
          top: rect.top + rect.height / 2,
          left: rect.right + gap,
          transform: 'translateY(-50%)',
        };
      case 'right':
        return {
          top: rect.top + rect.height / 2,
          left: rect.left - gap,
          transform: 'translate(-100%, -50%)',
        };
      case 'top':
        return {
          top: rect.bottom + gap,
          left: rect.left + rect.width / 2,
          transform: 'translateX(-50%)',
        };
      case 'bottom':
        return {
          top: rect.top - gap,
          left: rect.left + rect.width / 2,
          transform: 'translate(-50%, -100%)',
        };
      default:
        return undefined;
    }
  }, [tooltip, position]);

  return (
    <div className={tooltipStyles.tooltip} style={style} role="tooltip">
      <span className={tooltipStyles.tooltipLabel}>{tooltip.label}</span>
      {tooltip.description ? (
        <span className={tooltipStyles.tooltipDescription}>
          {tooltip.description}
        </span>
      ) : null}
    </div>
  );
}
