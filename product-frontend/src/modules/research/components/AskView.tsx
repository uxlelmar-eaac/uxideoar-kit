'use client';

import React, { useEffect, useRef, useState } from 'react';
import { HiOutlineChatBubbleLeftRight, HiPaperAirplane } from 'react-icons/hi2';
import { Chip, IconButton, Input, Skeleton, StatusPage } from '@/common/ui';
import type { ResearchDetail } from '../api/research.api';
import { useResearchActions, useResearchMessages } from '../hooks/useResearch';
import styles from '../styles/ResearchWorkspace.module.css';

const COPY = {
  emptyTitle: 'Pregunta a tus fuentes',
  emptyDescription: 'Las respuestas salen solo de las fuentes en uso y citan de dónde viene cada dato.',
  noSources: 'Agrega o activa al menos una fuente para poder preguntar.',
  input: 'Tu pregunta',
  placeholder: 'Pregunta algo sobre tus fuentes…',
  send: 'Enviar',
  thinking: 'Leyendo tus fuentes…',
  cite: (n: number) => `Leer la fuente ${n}`,
};

const SUGGESTIONS = [
  '¿Qué datos se contradicen entre las fuentes?',
  'Dame tres cifras sorprendentes con su fuente',
  '¿Qué falta por investigar?',
];

/** «Preguntar»: a chat answered only from the included sources, with clickable citations. */
export function AskView({ research, onCite }: { research: ResearchDetail; onCite: (sourceId: string) => void }) {
  const messages = useResearchMessages(research.id, true);
  const { ask } = useResearchActions(research.id);
  const [question, setQuestion] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const numbers = new Map(research.sources.map((source, index) => [source.id, index + 1]));
  const canAsk = research.sources.some((source) => source.included && source.status === 'READY');

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages.data, ask.isPending]);

  const send = (text: string) => {
    const value = text.trim();
    if (!value || ask.isPending) return;
    ask.mutate(value, { onSuccess: () => setQuestion('') });
  };

  const list = messages.data ?? [];
  return (
    <div className={styles.ask}>
      <div className={styles.thread} aria-live="polite">
        {messages.isLoading && <Skeleton lines={3} />}
        {messages.isSuccess && list.length === 0 && (
          <StatusPage
            compact
            icon={<HiOutlineChatBubbleLeftRight />}
            title={COPY.emptyTitle}
            description={canAsk ? COPY.emptyDescription : COPY.noSources}
          >
            {canAsk &&
              SUGGESTIONS.map((suggestion) => (
                <Chip key={suggestion} onClick={() => send(suggestion)}>
                  {suggestion}
                </Chip>
              ))}
          </StatusPage>
        )}
        {list.map((message) => (
          <div key={message.id} className={message.role === 'user' ? styles.bubbleUser : styles.bubbleAssistant}>
            <p className={styles.bubbleText}>{message.content}</p>
            {message.citations.length > 0 && (
              <div className={styles.factMeta}>
                {message.citations.map((id) => {
                  const n = numbers.get(id);
                  return n ? (
                    <Chip key={id} className={styles.cite} aria-label={COPY.cite(n)} onClick={() => onCite(id)}>
                      {n}
                    </Chip>
                  ) : null;
                })}
              </div>
            )}
          </div>
        ))}
        {ask.isPending && <p className={styles.thinking}>{COPY.thinking}</p>}
        {ask.error && (
          <p role="alert" className={styles.failed}>
            {ask.error.message}
          </p>
        )}
        <div ref={endRef} />
      </div>
      <form
        className={styles.composer}
        onSubmit={(event) => {
          event.preventDefault();
          send(question);
        }}
      >
        <Input
          label={COPY.input}
          hideLabel
          placeholder={COPY.placeholder}
          value={question}
          maxLength={2000}
          disabled={!canAsk}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <IconButton
          type="submit"
          variant="primary"
          aria-label={COPY.send}
          icon={<HiPaperAirplane />}
          disabled={!canAsk || !question.trim() || ask.isPending}
        />
      </form>
    </div>
  );
}
