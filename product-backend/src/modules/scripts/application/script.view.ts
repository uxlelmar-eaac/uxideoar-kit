import type { Script, ScriptMessage, ScriptVersion } from '@prisma/client';
import {
  parseProgress,
  type ProgressStep,
} from '../../research/domain/research-progress';
import {
  isScriptDraftTone,
  DEFAULT_TONE,
  type ScriptDraftTone,
} from '../../render/domain/script-draft';
import {
  parseScriptBlocks,
  parseScriptPublish,
  scriptStats,
  toNarration,
  type ScriptBlock,
  type ScriptPublish,
} from '../domain/script-blocks';
import type { BlockChange, ReviewNote } from '../domain/script-prompts';
import type { ScriptReview } from '../domain/script-review';

const EXCERPT_CHARS = 200;

export interface ScriptSummaryView {
  id: string;
  title: string;
  status: Script['status'];
  research: { id: string; title: string } | null;
  tone: ScriptDraftTone;
  durationSeconds: number;
  wordCount: number;
  estimatedSeconds: number;
  excerpt: string;
  projectCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ScriptDetailView extends ScriptSummaryView {
  angleId: string | null;
  factIds: string[];
  styleId: string | null;
  blocks: ScriptBlock[];
  publish: ScriptPublish | null;
  /** Local checks, recomputed on every read. */
  review: ScriptReview;
  /** Notes from the last AI review, if one ran. */
  aiNotes: { notes: ReviewNote[]; generatedAt: string } | null;
  lastError: string | null;
  /** What the last AI draft did, step by step (live while `WRITING`). */
  progress: ProgressStep[];
  projects: Array<{ id: string; title: string }>;
}

export interface ScriptVersionView {
  id: string;
  label: string;
  origin: string;
  blocks: ScriptBlock[];
  wordCount: number;
  createdAt: string;
}

export interface ScriptMessageView {
  id: string;
  role: string;
  content: string;
  /** Proposed block texts, with the text they replace. */
  proposal: Array<BlockChange & { before: string }>;
  createdAt: string;
}

export type ScriptRow = Script & {
  research: { id: string; title: string } | null;
  _count: { projects: number };
};

export const toneOf = (value: string): ScriptDraftTone =>
  isScriptDraftTone(value) ? value : DEFAULT_TONE;

export const factIdsOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((id): id is string => typeof id === 'string')
    : [];

export function toSummaryView(row: ScriptRow): ScriptSummaryView {
  const blocks = parseScriptBlocks(row.blocks);
  const narration = toNarration(blocks).replace(/\s+/g, ' ');
  const stats = scriptStats(blocks);
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    research: row.research,
    tone: toneOf(row.tone),
    durationSeconds: row.durationSeconds,
    wordCount: stats.wordCount,
    estimatedSeconds: stats.estimatedSeconds,
    excerpt:
      narration.length > EXCERPT_CHARS
        ? `${narration.slice(0, EXCERPT_CHARS)}…`
        : narration,
    projectCount: row._count.projects,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function parseAiNotes(
  value: unknown,
): { notes: ReviewNote[]; generatedAt: string } | null {
  if (!value || typeof value !== 'object') return null;
  const { notes, generatedAt } = value as {
    notes?: unknown;
    generatedAt?: unknown;
  };
  if (!Array.isArray(notes) || typeof generatedAt !== 'string') return null;
  return {
    notes: notes.filter(
      (note): note is ReviewNote =>
        typeof note === 'object' &&
        note !== null &&
        typeof (note as ReviewNote).note === 'string',
    ),
    generatedAt,
  };
}

export function toDetailView(
  row: ScriptRow & { projects: Array<{ id: string; title: string }> },
  review: ScriptReview,
): ScriptDetailView {
  return {
    ...toSummaryView(row),
    angleId: row.angleId,
    factIds: factIdsOf(row.factIds),
    styleId: row.styleId,
    blocks: parseScriptBlocks(row.blocks),
    publish: parseScriptPublish(row.publish),
    review,
    aiNotes: parseAiNotes(row.review),
    lastError: row.lastError,
    progress: parseProgress(row.progress),
    projects: row.projects,
  };
}

export function toVersionView(row: ScriptVersion): ScriptVersionView {
  const blocks = parseScriptBlocks(row.blocks);
  return {
    id: row.id,
    label: row.label,
    origin: row.origin,
    blocks,
    wordCount: scriptStats(blocks).wordCount,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toMessageView(row: ScriptMessage): ScriptMessageView {
  const proposal = Array.isArray(row.proposal)
    ? (row.proposal as unknown[]).filter(
        (change): change is BlockChange & { before: string } =>
          typeof change === 'object' &&
          change !== null &&
          typeof (change as BlockChange).blockId === 'string' &&
          typeof (change as BlockChange).text === 'string',
      )
    : [];
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    proposal: proposal.map(change => ({
      ...change,
      before: change.before ?? '',
    })),
    createdAt: row.createdAt.toISOString(),
  };
}
