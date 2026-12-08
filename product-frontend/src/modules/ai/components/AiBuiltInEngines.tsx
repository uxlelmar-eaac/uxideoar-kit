'use client';

import type { CSSProperties } from 'react';
import { Badge, type BadgeTone } from '@/common/ui';
import { usePresenterCapabilities } from '@/modules/creative/hooks/useCreative';
import { useSearchEngines } from '@/modules/research/hooks/useResearch';
import { useVoiceEngine } from '@/modules/voices/hooks/useVoiceLibrary';
import { aiConnectionsCopy } from '../i18n/aiConnections.es';
import { AI_BUILT_IN_ENGINES, aiCapabilityFrameStyle, type AiBuiltInEngineId, type AiCapability } from '../lib/aiCapabilities';
import capabilityStyles from '../styles/AiCapabilities.module.css';
import styles from '../styles/AiConnections.module.css';
import { AiCapabilityTags } from './AiCapabilityLegend';

const copy = aiConnectionsCopy.builtIn;

type EngineState = 'on' | 'off' | 'unknown';

const STATE_TONE: Record<EngineState, BadgeTone> = { on: 'success', off: 'neutral', unknown: 'neutral' };

/**
 * Engines the deployment runs itself (no user key): the GPU worker, voice
 * cloning and the free web search. Each one reports whether it answers now.
 */
export default function AiBuiltInEngines({ activeCapability }: { activeCapability: AiCapability | null }) {
  const gpu = usePresenterCapabilities();
  const voice = useVoiceEngine();
  const search = useSearchEngines();

  const stateOf: Record<AiBuiltInEngineId, EngineState> = {
    gpu: gpu.data ? (gpu.data.gpuAvatar ? 'on' : 'off') : 'unknown',
    'voice-clone': voice.data ? (voice.data.clone.state === 'up' ? 'on' : 'off') : 'unknown',
    'free-search': search.data
      ? search.data.some((engine) => engine.id === 'local' && engine.available)
        ? 'on'
        : 'off'
      : 'unknown',
  };

  const engines = AI_BUILT_IN_ENGINES.filter(
    (engine) => activeCapability === null || engine.capabilities.includes(activeCapability),
  );
  if (engines.length === 0) return null;

  return (
    <section aria-labelledby="ai-group-built-in" className={styles.group}>
      <div className={styles.groupHead}>
        <h2 className={styles.groupTitle} id="ai-group-built-in">
          {copy.title}
        </h2>
        <p className={styles.hint}>{copy.hint}</p>
      </div>
      <ul className={styles.cardGrid}>
        {engines.map((engine) => {
          const state = stateOf[engine.id];
          const text = copy.engines[engine.id];
          return (
            <li
              className={`${styles.builtInCard} ${capabilityStyles.framed}`}
              data-frames={Math.min(engine.capabilities.length, 3)}
              key={engine.id}
              style={aiCapabilityFrameStyle(engine.capabilities) as CSSProperties}
            >
              <div className={styles.cardHead}>
                <div className={styles.cardText}>
                  <span className={styles.name}>{text.name}</span>
                  <span className={styles.description}>{text.models}</span>
                </div>
                <Badge tone={STATE_TONE[state]}>{copy.state[state]}</Badge>
              </div>
              <AiCapabilityTags capabilities={engine.capabilities} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
