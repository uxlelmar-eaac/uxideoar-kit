import type { Research, ResearchMessage, ResearchSource } from '@prisma/client';
import {
  parseResearchBrief,
  type BriefEngine,
  type ResearchBrief,
} from '../domain/research-brief';
import { parseProgress, type ProgressStep } from '../domain/research-progress';

const EXCERPT_CHARS = 280;

export interface ResearchSummaryView {
  id: string;
  title: string;
  question: string;
  status: Research['status'];
  sourceCount: number;
  projectCount: number;
  engine: BriefEngine | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchSourceView {
  id: string;
  kind: ResearchSource['kind'];
  url: string | null;
  title: string;
  status: ResearchSource['status'];
  error: string | null;
  included: boolean;
  excerpt: string;
  textLength: number;
  meta: Record<string, unknown> | null;
  createdAt: string;
}

export interface ResearchDetailView extends ResearchSummaryView {
  brief: ResearchBrief | null;
  chosenAngleId: string | null;
  lastError: string | null;
  /** Steps of the last run, live while it is `RUNNING`. */
  progress: ProgressStep[];
  sources: ResearchSourceView[];
  projects: Array<{ id: string; title: string }>;
}

export interface ResearchMessageView {
  id: string;
  role: string;
  content: string;
  citations: string[];
  createdAt: string;
}

export type ResearchWithCounts = Research & {
  _count: { sources: number; projects: number };
};

export function toSummaryView(row: ResearchWithCounts): ResearchSummaryView {
  return {
    id: row.id,
    title: row.title,
    question: row.question,
    status: row.status,
    sourceCount: row._count.sources,
    projectCount: row._count.projects,
    engine: parseResearchBrief(row.brief)?.engine ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toSourceView(row: ResearchSource): ResearchSourceView {
  const text = row.text.replace(/\s+/g, ' ').trim();
  return {
    id: row.id,
    kind: row.kind,
    url: row.url,
    title: row.title,
    status: row.status,
    error: row.error,
    included: row.included,
    excerpt:
      text.length > EXCERPT_CHARS ? `${text.slice(0, EXCERPT_CHARS)}…` : text,
    textLength: row.text.length,
    meta: (row.meta as Record<string, unknown> | null) ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toDetailView(
  row: ResearchWithCounts & {
    sources: ResearchSource[];
    projects: Array<{ id: string; title: string }>;
  },
): ResearchDetailView {
  return {
    ...toSummaryView(row),
    brief: parseResearchBrief(row.brief),
    chosenAngleId: row.chosenAngleId,
    lastError: row.lastError,
    progress: parseProgress(row.progress),
    sources: row.sources.map(toSourceView),
    projects: row.projects,
  };
}

export function toMessageView(row: ResearchMessage): ResearchMessageView {
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    citations: Array.isArray(row.citations)
      ? (row.citations as unknown[]).map(String)
      : [],
    createdAt: row.createdAt.toISOString(),
  };
}
