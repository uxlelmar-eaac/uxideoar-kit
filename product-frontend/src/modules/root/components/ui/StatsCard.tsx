'use client';

import type React from 'react';
import { Card } from '@/common/ui';
import styles from '@/modules/root/styles/StatsPage.module.css';

interface StatsCardProps {
  label: string;
  value: number;
  icon?: React.ReactNode;
  hint?: string;
}

const formatNumber = (value: number) => new Intl.NumberFormat('es-MX').format(value);

/** KPI card of the root panels: label, big number and an optional hint. */
export function StatsCard({ label, value, icon, hint }: StatsCardProps) {
  return (
    <Card variant="raised" className={styles.kpi}>
      <span className={styles.kpiLabel}>
        {icon && <span className={styles.kpiIcon} aria-hidden="true">{icon}</span>}
        {label}
      </span>
      <span className={styles.kpiValue}>{formatNumber(value)}</span>
      {hint && <span className={styles.kpiHint}>{hint}</span>}
    </Card>
  );
}
