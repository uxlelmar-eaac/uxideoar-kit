'use client';

import { useState } from 'react';
import { Button, Textarea } from '@/common/ui';
import type { AgentMessage } from '../api/studio-projects.api';
import styles from '../styles/StudioComposer.module.css';

const COPY = {
  title: 'Agente',
  you: 'Tú',
  agent: 'Agente',
  messageLabel: 'Mensaje al agente',
  defaultPlaceholder: 'Tema o enlace(s)… el agente investiga fuentes y avanza las etapas',
  working: 'Trabajando…',
  send: 'Enviar',
  sectionLabel: 'Chat del estilo',
  clearReference: 'Quitar referencia',
  referencePrefix: 'Referencia',
};

export type ChatSceneReference = {
  label: string;
  text: string;
};

/** Project agent thread: topic/URL or NL follow-up changes. */
export default function StudioChat({
  messages,
  busy,
  onSend,
  placeholder,
  reference = null,
  onClearReference,
}: {
  messages: AgentMessage[];
  busy: boolean;
  onSend: (content: string) => Promise<void>;
  placeholder?: string;
  reference?: ChatSceneReference | null;
  onClearReference?: () => void;
}) {
  const [draft, setDraft] = useState('');

  const submit = async () => {
    const text = draft.trim();
    if ((!text && !reference) || busy) return;
    const payload = reference ? (text ? `${reference.text}\n\n${text}` : reference.text) : text;
    setDraft('');
    onClearReference?.();
    await onSend(payload);
  };

  return (
    <section aria-label={COPY.sectionLabel} className={styles.studioChat}>
      <p className={styles.stripTitle}>{COPY.title}</p>
      <ul className={styles.chatLog}>
        {messages.map(message => (
          <li
            key={message.id}
            className={message.role === 'user' ? styles.chatUser : styles.chatAssistant}
          >
            <span className={styles.hint}>{message.role === 'user' ? COPY.you : COPY.agent}</span>
            <pre className={styles.chatBody}>{message.content}</pre>
          </li>
        ))}
      </ul>
      {reference && (
        <div className={styles.chatReference} role="status">
          <span className={styles.hint}>
            {COPY.referencePrefix}: {reference.label}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => onClearReference?.()}
          >
            {COPY.clearReference}
          </Button>
        </div>
      )}
      <div className={styles.chatComposer}>
        <Textarea
          label={COPY.messageLabel}
          hideLabel
          className={styles.textarea}
          disabled={busy}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              void submit();
            }
          }}
          placeholder={placeholder ?? COPY.defaultPlaceholder}
          rows={2}
          value={draft}
        />
        <Button
          variant="secondary"
          disabled={busy || (draft.trim().length === 0 && !reference)}
          onClick={() => void submit()}
        >
          {busy ? COPY.working : COPY.send}
        </Button>
      </div>
    </section>
  );
}
