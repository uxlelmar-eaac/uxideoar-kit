'use client';

import { Input } from '@/common/ui';
import type { AiProvider } from '../api/ai-connections.api';
import { aiConnectionsCopy } from '../i18n/aiConnections.es';
import styles from '../styles/AiConnections.module.css';

export interface AiLocalServerDraft {
  baseUrl: string;
  model: string;
}

export const EMPTY_LOCAL_SERVER: AiLocalServerDraft = { baseUrl: '', model: '' };

/**
 * Where the local model answers. The catalog default (127.0.0.1) is the API
 * host itself, which inside Docker is the backend container, so the user
 * needs to point it at the machine that really runs Ollama or LM Studio.
 */
export default function AiLocalServerFields({
  provider,
  value,
  onChange,
}: {
  provider: AiProvider;
  value: AiLocalServerDraft;
  onChange: (next: AiLocalServerDraft) => void;
}) {
  return (
    <>
      <Input
        className={styles.input}
        hint={aiConnectionsCopy.localServerUrlHint(provider.baseUrl)}
        inputMode="url"
        label={aiConnectionsCopy.localServerUrl}
        onChange={event => onChange({ ...value, baseUrl: event.target.value })}
        placeholder={provider.baseUrl ?? 'http://192.168.0.50:11434/v1'}
        type="url"
        value={value.baseUrl}
      />
      <Input
        className={styles.input}
        hint={aiConnectionsCopy.localModelHint(provider.defaultModel)}
        label={aiConnectionsCopy.localModel}
        onChange={event => onChange({ ...value, model: event.target.value })}
        placeholder={provider.defaultModel ?? ''}
        value={value.model}
      />
    </>
  );
}

/** Only the fields the user filled travel; the backend keeps its defaults for the rest. */
export function localServerInput(draft: AiLocalServerDraft): { baseUrl?: string; model?: string } {
  const baseUrl = draft.baseUrl.trim();
  const model = draft.model.trim();
  return { ...(baseUrl ? { baseUrl } : {}), ...(model ? { model } : {}) };
}
