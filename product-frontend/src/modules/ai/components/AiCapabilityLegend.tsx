'use client';

import type { CSSProperties } from 'react';
import { Button } from '@/common/ui';
import { aiConnectionsCopy } from '../i18n/aiConnections.es';
import { AI_CAPABILITY_COLOR_TOKEN, AI_CAPABILITY_ORDER, type AiCapability } from '../lib/aiCapabilities';
import styles from '../styles/AiCapabilities.module.css';

const copy = aiConnectionsCopy.capabilities;

interface AiCapabilityLegendProps {
  /** Capability the page is filtered by; null shows every connection. */
  activeCapability: AiCapability | null;
  onActiveCapabilityChange: (capability: AiCapability | null) => void;
  /** How many connections serve each capability; a capability with none is not shown. */
  providerCountByCapability: Record<AiCapability, number>;
}

/** Color key of the page. Each entry also filters the connections by what they make. */
export default function AiCapabilityLegend({
  activeCapability,
  onActiveCapabilityChange,
  providerCountByCapability,
}: AiCapabilityLegendProps) {
  const offered = AI_CAPABILITY_ORDER.filter((capability) => providerCountByCapability[capability] > 0);
  return (
    <div aria-label={copy.legendLabel} className={styles.legend} role="group">
      <Button
        aria-pressed={activeCapability === null}
        className={styles.legendItem}
        onClick={() => onActiveCapabilityChange(null)}
        size="sm"
        type="button"
        variant="ghost"
      >
        {copy.all}
      </Button>
      {offered.map((capability) => (
        <Button
          aria-pressed={activeCapability === capability}
          className={styles.legendItem}
          key={capability}
          onClick={() => onActiveCapabilityChange(activeCapability === capability ? null : capability)}
          style={{ '--legend-color': AI_CAPABILITY_COLOR_TOKEN[capability] } as CSSProperties}
          size="sm"
          type="button"
          variant="ghost"
        >
          <span aria-hidden className={styles.dot} />
          {copy.names[capability]}
          <span className={styles.count}>{providerCountByCapability[capability]}</span>
        </Button>
      ))}
    </div>
  );
}

/** Small colored tags that repeat, in words, what a card's frames say in color. */
export function AiCapabilityTags({
  capabilities,
  className = styles.tags,
}: {
  capabilities: readonly AiCapability[];
  /** Replaces the default list class, e.g. one that composes it with an indent. */
  className?: string;
}) {
  return (
    <ul aria-label={copy.cardLabel} className={className}>
      {capabilities.map((capability) => (
        <li
          className={styles.tag}
          key={capability}
          style={{ '--legend-color': AI_CAPABILITY_COLOR_TOKEN[capability] } as CSSProperties}
        >
          <span aria-hidden className={styles.dot} />
          {copy.names[capability]}
        </li>
      ))}
    </ul>
  );
}
