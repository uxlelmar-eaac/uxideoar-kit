'use client';

import { useEffect, useRef, useState } from 'react';
import { HiOutlineSparkles, HiPlus } from 'react-icons/hi2';
import { Button } from '@/common/ui';
import type { BriefFact } from '@/modules/research/api/research.api';
import type { ExtensionProposal, ReviewIssue, RewriteOp, RewriteProposal, ScriptBlock, ScriptBlockKind } from '../api/scripts.api';
import { BLOCK_KIND_LABEL, estimateSeconds, formatSeconds, nextBlockId, toNarration } from '../lib/scriptLabels';
import styles from '../styles/ScriptWorkspace.module.css';
import { ScriptBlockCard } from './ScriptBlockCard';

const MAX_BLOCKS = 24;
/** Same gap the server asks for before it extends: below it the script already fits. */
const MIN_EXTEND_SECONDS = 5;

const COPY = {
  total: (seconds: number, target: number) => `${formatSeconds(seconds)} de ${formatSeconds(target)}`,
  words: (count: number) => `${count} palabras`,
  over: 'Se pasa de la duración objetivo.',
  extend: (missing: number) => `Seguir escribiendo (faltan ${formatSeconds(missing)})`,
  extending: 'Escribiendo más…',
  extendLabel: 'Antes de seguir escribiendo',
  add: (kind: ScriptBlockKind) => `Agregar ${BLOCK_KIND_LABEL[kind].toLowerCase()}`,
  empty: 'El guion está vacío. Escríbelo con IA desde la cabecera o agrega un bloque.',
};

export interface ScriptBlockEditorProps {
  blocks: ScriptBlock[];
  onChange: (blocks: ScriptBlock[]) => void;
  /** Saves the blocks right away, keeping the previous text as a version. */
  onApply: (blocks: ScriptBlock[], label: string) => void;
  onRewrite: (input: { blockId: string; op: RewriteOp; selection?: string }) => Promise<RewriteProposal>;
  /** Asks the model for body blocks that fill the time left; the editor applies them as a version. */
  onExtend?: () => Promise<ExtensionProposal>;
  facts: BriefFact[];
  /** Fact ids chosen in the base: the only ones a block can cite. */
  allowedFactIds: string[];
  issues: ReviewIssue[];
  targetSeconds: number;
  focusBlockId: string | null;
  disabled?: boolean;
}

interface Selection {
  blockId: string;
  text: string;
}

/** «Editor»: the script as hook, body and closing blocks, each with its time, cited facts and AI rewrites. */
export function ScriptBlockEditor({
  blocks,
  onChange,
  onApply,
  onRewrite,
  onExtend,
  facts,
  allowedFactIds,
  issues,
  targetSeconds,
  focusBlockId,
  disabled = false,
}: ScriptBlockEditorProps) {
  const [proposals, setProposals] = useState<Record<string, RewriteProposal>>({});
  const [rewritingId, setRewritingId] = useState<string | null>(null);
  const [rewriteError, setRewriteError] = useState<string | null>(null);
  const [extending, setExtending] = useState(false);
  const selection = useRef<Selection | null>(null);
  const total = estimateSeconds(toNarration(blocks));
  const words = toNarration(blocks).split(/\s+/).filter(Boolean).length;
  const over = total > targetSeconds * 1.15;
  const missingSeconds = targetSeconds - total;
  const canExtend =
    Boolean(onExtend) && total > 0 && missingSeconds >= MIN_EXTEND_SECONDS && blocks.length < MAX_BLOCKS;

  useEffect(() => {
    if (!focusBlockId) return;
    document.getElementById(`script-block-${focusBlockId}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  }, [focusBlockId]);

  const update = (id: string, patch: Partial<ScriptBlock>) =>
    onChange(blocks.map((block) => (block.id === id ? { ...block, ...patch } : block)));

  const move = (index: number, delta: -1 | 1) => {
    const next = [...blocks];
    const [moved] = next.splice(index, 1);
    next.splice(index + delta, 0, moved);
    onChange(next);
  };

  const add = (kind: ScriptBlockKind) => {
    const block: ScriptBlock = { id: nextBlockId(blocks), kind, text: '', factIds: [] };
    if (kind === 'hook') onChange([block, ...blocks]);
    else if (kind === 'body') {
      const ctaIndex = blocks.findIndex((item) => item.kind === 'cta');
      onChange(ctaIndex < 0 ? [...blocks, block] : [...blocks.slice(0, ctaIndex), block, ...blocks.slice(ctaIndex)]);
    } else onChange([...blocks, block]);
  };

  const rewrite = async (block: ScriptBlock, op: RewriteOp) => {
    const selected = selection.current?.blockId === block.id ? selection.current.text.trim() : '';
    setRewritingId(block.id);
    setRewriteError(null);
    try {
      const proposal = await onRewrite({ blockId: block.id, op, selection: selected || undefined });
      setProposals((current) => ({ ...current, [block.id]: proposal }));
    } catch (error) {
      setRewriteError((error as Error).message);
    } finally {
      setRewritingId(null);
    }
  };

  const extend = async () => {
    if (!onExtend) return;
    setExtending(true);
    setRewriteError(null);
    try {
      const proposal = await onExtend();
      onApply(proposal.blocks, COPY.extendLabel);
    } catch (error) {
      setRewriteError((error as Error).message);
    } finally {
      setExtending(false);
    }
  };

  const dropProposal = (id: string) =>
    setProposals((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });

  const accept = (block: ScriptBlock, proposal: RewriteProposal) => {
    dropProposal(block.id);
    onApply(
      blocks.map((item) => (item.id === block.id ? { ...item, text: proposal.after } : item)),
      `Antes de reescribir «${BLOCK_KIND_LABEL[block.kind]}»`,
    );
  };

  return (
    <div className={styles.stack}>
      <div className={styles.summary} data-over={over}>
        <strong>{COPY.total(total, targetSeconds)}</strong>
        <span className={styles.muted}>{COPY.words(words)}</span>
        {over && <span className={styles.error}>{COPY.over}</span>}
        {canExtend && (
          <Button
            size="sm"
            variant="secondary"
            iconStart={<HiOutlineSparkles />}
            loading={extending}
            loadingLabel={COPY.extending}
            disabled={disabled}
            onClick={() => void extend()}
          >
            {COPY.extend(missingSeconds)}
          </Button>
        )}
      </div>
      {rewriteError && (
        <p role="alert" className={styles.error}>
          {rewriteError}
        </p>
      )}
      {blocks.length === 0 && !disabled && <p className={styles.hint}>{COPY.empty}</p>}
      <ol className={styles.blocks}>
        {blocks.map((block, index) => (
          <ScriptBlockCard
            key={block.id}
            block={block}
            index={index}
            count={blocks.length}
            facts={facts}
            allowedFactIds={allowedFactIds}
            issues={issues.filter((issue) => issue.blockId === block.id && issue.severity !== 'info')}
            disabled={disabled}
            flash={focusBlockId === block.id}
            proposal={proposals[block.id] ?? null}
            rewriting={rewritingId === block.id}
            onUpdate={(patch) => update(block.id, patch)}
            onMove={(delta) => move(index, delta)}
            onRemove={() => onChange(blocks.filter((item) => item.id !== block.id))}
            onRewrite={(op) => void rewrite(block, op)}
            onAccept={() => accept(block, proposals[block.id])}
            onDiscard={() => dropProposal(block.id)}
            onSelectText={(text) => {
              selection.current = { blockId: block.id, text };
            }}
          />
        ))}
      </ol>
      <div className={styles.addRow}>
        {(['hook', 'body', 'cta'] as const).map((kind) => (
          <Button
            key={kind}
            size="sm"
            variant="secondary"
            iconStart={<HiPlus />}
            disabled={disabled || blocks.length >= MAX_BLOCKS}
            onClick={() => add(kind)}
          >
            {COPY.add(kind)}
          </Button>
        ))}
      </div>
    </div>
  );
}
