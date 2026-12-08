'use client';

import React from 'react';
import {
  HiArrowDown,
  HiArrowUp,
  HiOutlineBookmark,
  HiOutlineSparkles,
  HiOutlineTrash,
} from 'react-icons/hi2';
import { Button, Checkbox, IconButton, MenuButton, Popover, Select, Textarea, buttonClassName } from '@/common/ui';
import type { BriefFact } from '@/modules/research/api/research.api';
import type {
  ReviewIssue,
  RewriteOp,
  RewriteProposal,
  ScriptBlock,
  ScriptBlockKind,
} from '../api/scripts.api';
import {
  BLOCK_KIND_HINT,
  BLOCK_KIND_LABEL,
  REWRITE_LABEL,
  estimateSeconds,
  factLabel,
  formatSeconds,
} from '../lib/scriptLabels';
import styles from '../styles/ScriptWorkspace.module.css';

const MAX_BLOCK_CHARS = 4000;
const REWRITE_OPS: RewriteOp[] = ['shorten', 'lengthen', 'simplify', 'tone', 'hook'];
const KIND_OPTIONS = (Object.keys(BLOCK_KIND_LABEL) as ScriptBlockKind[]).map((kind) => ({
  value: kind,
  label: BLOCK_KIND_LABEL[kind],
}));

const COPY = {
  kind: 'Tipo de bloque',
  text: (n: number) => `Texto del bloque ${n}`,
  up: 'Subir bloque',
  down: 'Bajar bloque',
  remove: 'Quitar bloque',
  rewrite: 'Reescribir con IA',
  rewriting: 'Reescribiendo…',
  facts: 'Hechos',
  factsTitle: 'Hechos que cita este bloque',
  noFacts: 'Elige hechos en la base del guion para poder citarlos.',
  before: 'Antes',
  after: 'Propuesta',
  accept: 'Aceptar',
  discard: 'Descartar',
  seconds: (seconds: number, target?: number | null) =>
    target ? `~${formatSeconds(seconds)} / ${formatSeconds(target)}` : `~${formatSeconds(seconds)}`,
  target: 'Segundos para este bloque',
  noTarget: 'Sin tiempo fijo',

};


/** One block of the editor: kind, AI rewrite, text, cited facts, target time and the pending proposal. */
export function ScriptBlockCard({
  block,
  index,
  count,
  facts,
  allowedFactIds,
  issues,
  disabled,
  flash,
  proposal,
  rewriting,
  onUpdate,
  onMove,
  onRemove,
  onRewrite,
  onAccept,
  onDiscard,
  onSelectText,
}: {
  block: ScriptBlock;
  index: number;
  count: number;
  facts: BriefFact[];
  allowedFactIds: string[];
  issues: ReviewIssue[];
  disabled: boolean;
  flash: boolean;
  proposal: RewriteProposal | null;
  rewriting: boolean;
  onUpdate: (patch: Partial<ScriptBlock>) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  onRewrite: (op: RewriteOp) => void;
  onAccept: () => void;
  onDiscard: () => void;
  onSelectText: (text: string) => void;
}) {
  const seconds = estimateSeconds(block.text);
  const numberOf = new Map(facts.map((fact, position) => [fact.id, position]));
  const allowed = facts.filter((fact) => allowedFactIds.includes(fact.id) || block.factIds.includes(fact.id));
  const readSelection = (event: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const node = event.currentTarget;
    onSelectText(node.value.slice(node.selectionStart, node.selectionEnd));
  };

  return (
    <li id={`script-block-${block.id}`} className={styles.block} data-kind={block.kind} data-flash={flash}>
      <div className={styles.blockHead}>
        <Select
          label={COPY.kind}
          hideLabel
          className={styles.kindSelect}
          value={block.kind}
          disabled={disabled}
          onChange={(event) => onUpdate({ kind: event.target.value as ScriptBlockKind })}
          options={KIND_OPTIONS}
        />
        <span className={styles.muted} title={BLOCK_KIND_HINT[block.kind]}>
          {COPY.seconds(seconds, block.targetSeconds)}
        </span>
        <span className={styles.spacer} />
        <MenuButton
          label={COPY.rewrite}
          triggerClassName={buttonClassName({ variant: 'ghost', size: 'sm' })}
          icon={
            <>
              <HiOutlineSparkles aria-hidden /> {rewriting ? COPY.rewriting : COPY.rewrite}
            </>
          }
          items={REWRITE_OPS.map((op) => ({
            label: REWRITE_LABEL[op],
            disabled: disabled || rewriting || !block.text.trim(),
            onSelect: () => onRewrite(op),
          }))}
        />
        <IconButton
          size="sm"
          aria-label={COPY.up}
          icon={<HiArrowUp />}
          disabled={disabled || index === 0}
          onClick={() => onMove(-1)}
        />
        <IconButton
          size="sm"
          aria-label={COPY.down}
          icon={<HiArrowDown />}
          disabled={disabled || index === count - 1}
          onClick={() => onMove(1)}
        />
        <IconButton
          size="sm"
          aria-label={COPY.remove}
          icon={<HiOutlineTrash />}
          disabled={disabled}
          onClick={onRemove}
        />
      </div>

      <Textarea
        label={COPY.text(index + 1)}
        hideLabel
        autoGrow
        rows={3}
        maxRows={16}
        className={styles.blockText}
        value={block.text}
        maxLength={MAX_BLOCK_CHARS}
        disabled={disabled}
        placeholder={BLOCK_KIND_HINT[block.kind]}
        onChange={(event) => onUpdate({ text: event.target.value })}
        onSelect={readSelection}
        onKeyUp={readSelection}
        onMouseUp={readSelection}
      />

      <div className={styles.blockFoot}>
        <Popover
          trigger={
            <>
              <HiOutlineBookmark aria-hidden /> {COPY.facts}
            </>
          }
          triggerClassName={buttonClassName({ variant: 'ghost', size: 'sm' })}
          align="start"
          panelClassName={styles.factPicker}
        >
          <p className={styles.sectionTitle}>{COPY.factsTitle}</p>
          {allowed.length === 0 && <p className={styles.hint}>{COPY.noFacts}</p>}
          {allowed.map((fact) => (
            <Checkbox
              key={fact.id}
              checked={block.factIds.includes(fact.id)}
              onChange={(event) =>
                onUpdate({
                  factIds: event.target.checked
                    ? [...block.factIds, fact.id]
                    : block.factIds.filter((id) => id !== fact.id),
                })
              }
              label={
                <span className={styles.factOption}>
                  <span className={styles.factNumber}>{factLabel(numberOf.get(fact.id) ?? 0)}</span>
                  <span>{fact.text}</span>
                </span>
              }
            />
          ))}
        </Popover>
        {block.factIds.map((id) => {
          const position = numberOf.get(id);
          const fact = position === undefined ? null : facts[position];
          return (
            <span key={id} className={styles.factChip} title={fact?.text}>
              {position === undefined ? '?' : factLabel(position)}
            </span>
          );
        })}
        <span className={styles.spacer} />
        <Select
          label={COPY.target}
          hideLabel
          value={String(block.targetSeconds ?? '')}
          disabled={disabled}
          onChange={(event) => onUpdate({ targetSeconds: event.target.value ? Number(event.target.value) : null })}
          options={[
            { value: '', label: COPY.noTarget },
            ...[3, 5, 8, 10, 15, 20, 30, 45, 60].map((value) => ({ value: String(value), label: `${value} s` })),
          ]}
        />
      </div>

      {issues.length > 0 && (
        <ul className={styles.issues}>
          {issues.map((issue) => (
            <li key={issue.id} className={styles.issue} data-severity={issue.severity}>
              {issue.message}
            </li>
          ))}
        </ul>
      )}

      {proposal && (
        <div className={styles.proposal} role="group" aria-label={COPY.after}>
          <div className={styles.proposalSide}>
            <span className={styles.muted}>{COPY.before}</span>
            <p className={`${styles.proposalText} ${styles.proposalBefore}`}>{proposal.before}</p>
          </div>
          <div className={styles.proposalSide}>
            <span className={styles.muted}>
              {COPY.after} · {formatSeconds(estimateSeconds(proposal.after))}
            </span>
            <p className={styles.proposalText}>{proposal.after}</p>
          </div>
          <div className={styles.proposalActions}>
            <Button size="sm" variant="ghost" onClick={onDiscard}>
              {COPY.discard}
            </Button>
            <Button size="sm" onClick={onAccept}>
              {COPY.accept}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
