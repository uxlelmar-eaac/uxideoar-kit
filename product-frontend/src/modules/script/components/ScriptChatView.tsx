'use client';

import React, { useEffect, useRef, useState } from 'react';
import { HiOutlineChatBubbleLeftRight, HiPaperAirplane } from 'react-icons/hi2';
import { Button, Chip, IconButton, Input, Skeleton, StatusPage } from '@/common/ui';
import type { BlockProposal, ScriptBlock } from '../api/scripts.api';
import { useScriptActions, useScriptMessages } from '../hooks/useScript';
import { BLOCK_KIND_LABEL, shortenSuggestion } from '../lib/scriptLabels';
import styles from '../styles/ScriptWorkspace.module.css';

const COPY = {
  emptyTitle: 'Pide cambios con tus palabras',
  emptyDescription: 'Tu modelo responde y propone el texto nuevo de cada bloque; tú decides qué aplicar.',
  noScript: 'Escribe el guion primero para poder conversar sobre él.',
  input: 'Tu pedido',
  placeholder: 'Ej. Haz el gancho más sorprendente y quita tecnicismos…',
  send: 'Enviar',
  thinking: 'Pensando…',
  apply: 'Aplicar',
  applyAll: 'Aplicar todo',
  applied: 'Aplicado',
  missing: 'Ese bloque ya no está en el guion.',
  before: 'Antes',
  after: 'Propuesta',
};

const suggestionsFor = (targetSeconds?: number | null): string[] => [
  'Haz el gancho más sorprendente',
  shortenSuggestion(targetSeconds),
  'Hazlo más cercano, como si hablaras con un amigo',
  'Agrega un ejemplo concreto en el desarrollo',
];

/** «Chat»: plain-words requests whose answers carry block proposals to apply one by one or all at once. */
export function ScriptChatView({
  scriptId,
  blocks,
  onApply,
  targetSeconds,
}: {
  scriptId: string;
  blocks: ScriptBlock[];
  /** The script's target length, so the suggestions never ask it to grow. */
  targetSeconds?: number | null;
  onApply: (blocks: ScriptBlock[], label: string) => void;
}) {
  const messages = useScriptMessages(scriptId, true);
  const { chat } = useScriptActions(scriptId);
  const [message, setMessage] = useState('');
  const [applied, setApplied] = useState<Set<string>>(new Set());
  const endRef = useRef<HTMLDivElement>(null);
  const hasScript = blocks.some((block) => block.text.trim());

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages.data, chat.isPending]);

  const send = (text: string) => {
    const value = text.trim();
    if (!value || chat.isPending) return;
    chat.mutate(value, { onSuccess: () => setMessage('') });
  };

  const apply = (messageId: string, changes: BlockProposal[]) => {
    const usable = changes.filter((change) => blocks.some((block) => block.id === change.blockId));
    if (usable.length === 0) return;
    onApply(
      blocks.map((block) => {
        const change = usable.find((item) => item.blockId === block.id);
        return change ? { ...block, text: change.text } : block;
      }),
      'Antes de un cambio del chat',
    );
    setApplied((current) => new Set([...current, ...usable.map((change) => `${messageId}:${change.blockId}`)]));
  };

  const list = messages.data ?? [];
  return (
    <div className={styles.chat}>
      <div className={styles.thread} aria-live="polite">
        {messages.isLoading && <Skeleton lines={3} />}
        {messages.isSuccess && list.length === 0 && (
          <StatusPage
            compact
            icon={<HiOutlineChatBubbleLeftRight />}
            title={COPY.emptyTitle}
            description={hasScript ? COPY.emptyDescription : COPY.noScript}
          >
            {hasScript &&
              suggestionsFor(targetSeconds).map((suggestion) => (
                <Chip key={suggestion} onClick={() => send(suggestion)}>
                  {suggestion}
                </Chip>
              ))}
          </StatusPage>
        )}
        {list.map((item) => {
          const pending = item.proposal.filter((change) => !applied.has(`${item.id}:${change.blockId}`));
          return (
            <div key={item.id} className={item.role === 'user' ? styles.bubbleUser : styles.bubbleAssistant}>
              <p className={styles.bubbleText}>{item.content}</p>
              {item.proposal.map((change) => {
                const index = blocks.findIndex((block) => block.id === change.blockId);
                const done = applied.has(`${item.id}:${change.blockId}`);
                return (
                  <div key={change.blockId} className={styles.proposal}>
                    <div className={styles.proposalSide}>
                      <span className={styles.muted}>
                        {index >= 0 ? `${index + 1}. ${BLOCK_KIND_LABEL[blocks[index].kind]}` : COPY.missing} · {COPY.before}
                      </span>
                      <p className={`${styles.proposalText} ${styles.proposalBefore}`}>{change.before}</p>
                    </div>
                    <div className={styles.proposalSide}>
                      <span className={styles.muted}>{COPY.after}</span>
                      <p className={styles.proposalText}>{change.text}</p>
                    </div>
                    <div className={styles.proposalActions}>
                      <Button size="sm" disabled={done || index < 0} onClick={() => apply(item.id, [change])}>
                        {done ? COPY.applied : COPY.apply}
                      </Button>
                    </div>
                  </div>
                );
              })}
              {pending.length > 1 && (
                <div className={styles.row}>
                  <span className={styles.spacer} />
                  <Button size="sm" variant="secondary" onClick={() => apply(item.id, pending)}>
                    {COPY.applyAll}
                  </Button>
                </div>
              )}
            </div>
          );
        })}
        {chat.isPending && <p className={styles.muted}>{COPY.thinking}</p>}
        {chat.error && (
          <p role="alert" className={styles.error}>
            {chat.error.message}
          </p>
        )}
        <div ref={endRef} />
      </div>
      <form
        className={styles.composer}
        onSubmit={(event) => {
          event.preventDefault();
          send(message);
        }}
      >
        <Input
          label={COPY.input}
          hideLabel
          placeholder={COPY.placeholder}
          value={message}
          maxLength={2000}
          disabled={!hasScript}
          onChange={(event) => setMessage(event.target.value)}
        />
        <IconButton
          type="submit"
          variant="primary"
          aria-label={COPY.send}
          icon={<HiPaperAirplane />}
          disabled={!hasScript || !message.trim() || chat.isPending}
        />
      </form>
    </div>
  );
}
