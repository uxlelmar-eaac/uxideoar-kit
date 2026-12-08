'use client';

import React, { useEffect, useState } from 'react';
import { Badge } from '@/common/ui';
import { DEFAULT_PALETTE, PRIMITIVE_PAIRS, type PrimitiveKey } from '@/common/theme/primitives';
import { auditPalette } from '@/common/theme/theme-audit';
import { uiCatalogCopy as COPY } from '../i18n/uiCatalog.es';
import styles from '../styles/UiCatalog.module.css';

function readLivePalette(): Record<PrimitiveKey, string> {
  const computed = getComputedStyle(document.documentElement);
  const palette = { ...DEFAULT_PALETTE };
  for (const key of Object.keys(palette) as PrimitiveKey[]) {
    const value = computed.getPropertyValue(key).trim();
    if (/^#[0-9a-f]{6}$/i.test(value)) palette[key] = value;
  }
  return palette;
}

/** Live primitives and the contrast audit of the pairs the UI really uses. */
export function UiCatalogPalette() {
  const [palette, setPalette] = useState(DEFAULT_PALETTE);
  useEffect(() => setPalette(readLivePalette()), []);
  const checks = auditPalette(palette);

  return (
    <div className={styles.palette}>
      <p className={styles.muted}>{COPY.palette.intro}</p>
      <ul className={styles.swatches}>
        {PRIMITIVE_PAIRS.map(pair => (
          <li
            key={pair.base.key}
            className={styles.swatch}
            style={{ '--swatch-bg': `var(${pair.base.key})`, '--swatch-fg': `var(${pair.on.key})` } as React.CSSProperties}
          >
            <span className={styles.swatchName}>{pair.base.label}</span>
            <code className={styles.swatchValue}>{palette[pair.base.key]}</code>
          </li>
        ))}
      </ul>

      <h3 className={styles.subheading}>{COPY.palette.pairs}</h3>
      <ul className={styles.checks}>
        {checks.map(check => (
          <li key={check.id} className={styles.check}>
            <span>{check.label}</span>
            <span className={styles.checkMeta}>
              <code>{check.ratio === null ? COPY.palette.noRatio : COPY.palette.ratio(check.ratio.toFixed(2))}</code>
              <Badge tone={check.level === 'fail' ? 'danger' : check.level === 'AA-large' ? 'warning' : 'success'}>
                {check.level}
              </Badge>
              <Badge emphasis="outline">{check.real ? COPY.palette.real : COPY.palette.nominal}</Badge>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
