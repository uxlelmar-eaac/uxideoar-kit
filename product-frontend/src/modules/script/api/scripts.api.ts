import { httpClient } from '@/common/api/HttpClient';
import type { ProgressStep } from '@/modules/research/api/research.api';
import type { ScriptDraftTone } from '@/modules/studio/api/render-jobs.api';

export type ScriptStatus = 'DRAFT' | 'WRITING' | 'READY' | 'FAILED';
export type ScriptBlockKind = 'hook' | 'body' | 'cta';
export type RewriteOp = 'shorten' | 'lengthen' | 'tone' | 'simplify' | 'hook';
export type VersionOrigin = 'manual' | 'draft' | 'rewrite' | 'chat' | 'restore';
export type ReviewSeverity = 'info' | 'warning' | 'error';

export interface ScriptBlock {
  id: string;
  kind: ScriptBlockKind;
  text: string;
  factIds: string[];
  targetSeconds?: number | null;
}

export interface ScriptPublish {
  title: string;
  description: string;
  hashtags: string[];
}

export interface ReviewIssue {
  id: string;
  kind: string;
  severity: ReviewSeverity;
  blockId: string | null;
  message: string;
  excerpt?: string;
}

export interface ScriptReview {
  issues: ReviewIssue[];
  wordCount: number;
  estimatedSeconds: number;
  targetSeconds: number;
  blocks: Array<{ blockId: string; seconds: number }>;
}

export interface ReviewNote {
  blockId: string | null;
  note: string;
}

export interface ScriptSummary {
  id: string;
  title: string;
  status: ScriptStatus;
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

export interface ScriptDetail extends ScriptSummary {
  angleId: string | null;
  factIds: string[];
  styleId: string | null;
  blocks: ScriptBlock[];
  publish: ScriptPublish | null;
  review: ScriptReview;
  aiNotes: { notes: ReviewNote[]; generatedAt: string } | null;
  lastError: string | null;
  /** What the last AI draft did, step by step; it grows while `WRITING`. */
  progress?: ProgressStep[];
  projects: Array<{ id: string; title: string }>;
  /** Only on a draft answer: the subscription failed and an API key wrote it. */
  notice?: 'subscription_fallback' | null;
}

export interface ScriptVersion {
  id: string;
  label: string;
  origin: VersionOrigin;
  blocks: ScriptBlock[];
  wordCount: number;
  createdAt: string;
}

export interface BlockProposal {
  blockId: string;
  text: string;
  before: string;
}

export interface ScriptMessage {
  id: string;
  role: string;
  content: string;
  proposal: BlockProposal[];
  createdAt: string;
}

export interface RewriteProposal {
  blockId: string;
  before: string;
  after: string;
  notice: 'subscription_fallback' | null;
}

/** New body blocks for the missing time; `blocks` is the whole script with them in place. */
export interface ExtensionProposal {
  blocks: ScriptBlock[];
  addedBlockIds: string[];
  notice: 'subscription_fallback' | null;
}

export interface ScriptCreateInput {
  title?: string;
  researchId?: string;
  angleId?: string;
  factIds?: string[];
  tone?: ScriptDraftTone;
  durationSeconds?: number;
  styleId?: string;
  projectId?: string;
}

export interface ScriptPatch {
  title?: string;
  researchId?: string | null;
  angleId?: string | null;
  factIds?: string[];
  tone?: ScriptDraftTone;
  durationSeconds?: number;
  styleId?: string | null;
  blocks?: ScriptBlock[];
  publish?: ScriptPublish;
  /** Keeps the current blocks as a version before replacing them. */
  snapshot?: { origin: VersionOrigin; label: string };
}

/**
 * Writing with the user's model can take a while: a subscription agent gets 180 s on the
 * server and the backup API key 45 s more, so the browser waits longer and shows the real error.
 */
const SLOW_TIMEOUT_MS = 240_000;

const base = (id: string) => `/scripts/${encodeURIComponent(id)}`;

export const listScripts = (): Promise<ScriptSummary[]> => httpClient.get('/scripts');

export const createScript = (input: ScriptCreateInput): Promise<ScriptDetail> =>
  httpClient.post('/scripts', input);

export const getScript = (id: string): Promise<ScriptDetail> => httpClient.get(base(id));

export const updateScript = (id: string, patch: ScriptPatch): Promise<ScriptDetail> =>
  httpClient.patch(base(id), patch);

export const deleteScript = (id: string): Promise<void> => httpClient.delete(base(id));

export const getScriptMarkdown = (id: string): Promise<{ markdown: string }> =>
  httpClient.get(`${base(id)}/markdown`);

export const importProjectScript = (projectId: string): Promise<ScriptDetail> =>
  httpClient.post(`/scripts/import/${encodeURIComponent(projectId)}`);

export const draftScript = (id: string): Promise<ScriptDetail> =>
  httpClient.post(`${base(id)}/draft`, undefined, { timeoutMs: SLOW_TIMEOUT_MS });

export const rewriteBlock = (
  id: string,
  input: { blockId: string; op: RewriteOp; tone?: ScriptDraftTone; selection?: string },
): Promise<RewriteProposal> => httpClient.post(`${base(id)}/rewrite`, input, { timeoutMs: SLOW_TIMEOUT_MS });

export const extendScript = (id: string): Promise<ExtensionProposal> =>
  httpClient.post(`${base(id)}/extend`, undefined, { timeoutMs: SLOW_TIMEOUT_MS });

/** Rewrites the blocks the last review flagged; the server keeps the old text as a version. */
export const fixScriptWithAi = (
  id: string,
): Promise<ScriptDetail & { changedBlockIds: string[]; notice: 'subscription_fallback' | null }> =>
  httpClient.post(`${base(id)}/fix`, undefined, { timeoutMs: SLOW_TIMEOUT_MS });

export const reviewScriptWithAi = (id: string): Promise<ScriptDetail> =>
  httpClient.post(`${base(id)}/review`, undefined, { timeoutMs: SLOW_TIMEOUT_MS });

export const writePublishCopy = (id: string): Promise<ScriptDetail> =>
  httpClient.post(`${base(id)}/publish`, undefined, { timeoutMs: SLOW_TIMEOUT_MS });

export const listScriptMessages = (id: string): Promise<ScriptMessage[]> => httpClient.get(`${base(id)}/messages`);

export const chatWithScript = (
  id: string,
  message: string,
): Promise<{ question: ScriptMessage; answer: ScriptMessage }> =>
  httpClient.post(`${base(id)}/messages`, { message }, { timeoutMs: SLOW_TIMEOUT_MS });

export const listScriptVersions = (id: string): Promise<ScriptVersion[]> => httpClient.get(`${base(id)}/versions`);

export const saveScriptVersion = (id: string, label?: string): Promise<ScriptVersion[]> =>
  httpClient.post(`${base(id)}/versions`, { label });

export const restoreScriptVersion = (id: string, versionId: string): Promise<ScriptDetail> =>
  httpClient.post(`${base(id)}/versions/${encodeURIComponent(versionId)}/restore`);

export const linkScriptToProject = (id: string, projectId: string): Promise<ScriptDetail> =>
  httpClient.post(`${base(id)}/link`, { projectId });
