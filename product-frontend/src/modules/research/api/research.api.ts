import { httpClient } from '@/common/api/HttpClient';

export type ResearchStatus = 'DRAFT' | 'RUNNING' | 'READY' | 'FAILED';
export type ResearchSourceKind = 'URL' | 'YOUTUBE' | 'FILE' | 'NOTE' | 'SEARCH';
export type ResearchSourceStatus = 'PENDING' | 'READY' | 'FAILED';
export type BriefEngine = 'llm' | 'local-llm' | 'extractive';
export type FactVerdict = 'supported' | 'unsupported' | 'disputed';
export type SearchEngineId = 'local' | 'tavily';
export type SearchHitOrigin = 'wikipedia' | 'duckduckgo' | 'searxng' | 'tavily';

export interface BriefFact {
  id: string;
  text: string;
  sourceIds: string[];
  verdict?: FactVerdict;
}

export interface BriefAngle {
  id: string;
  hook: string;
  pitch: string;
}

export interface ResearchBrief {
  summary: string;
  facts: BriefFact[];
  angles: BriefAngle[];
  risks: string[];
  engine: BriefEngine;
  generatedAt: string;
}

export interface ResearchSummary {
  id: string;
  title: string;
  question: string;
  status: ResearchStatus;
  sourceCount: number;
  projectCount: number;
  engine: BriefEngine | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchSource {
  id: string;
  kind: ResearchSourceKind;
  url: string | null;
  title: string;
  status: ResearchSourceStatus;
  error: string | null;
  included: boolean;
  excerpt: string;
  textLength: number;
  meta: Record<string, unknown> | null;
  createdAt: string;
}

export interface ResearchSourceWithText extends ResearchSource {
  text: string;
}

export type ProgressState = 'running' | 'done' | 'failed' | 'info';

/** One thing the research run did: search, read a source, ask the model… */
export interface ProgressStep {
  id: number;
  label: string;
  state: ProgressState;
  detail: string | null;
  startedAt: string;
  endedAt: string | null;
}

export interface ResearchDetail extends ResearchSummary {
  brief: ResearchBrief | null;
  chosenAngleId: string | null;
  lastError: string | null;
  /** Steps of the last run; filled live while the status is `RUNNING`. */
  progress?: ProgressStep[];
  sources: ResearchSource[];
  projects: Array<{ id: string; title: string }>;
}

export interface ResearchMessage {
  id: string;
  role: string;
  content: string;
  citations: string[];
  createdAt: string;
}

export interface SearchEngineOption {
  id: SearchEngineId;
  available: boolean;
  backends: string[];
  isDefault: boolean;
}

export interface SearchHit {
  title: string;
  url: string;
  snippet: string;
  origin: SearchHitOrigin;
  content?: string;
}

export interface ResearchPatch {
  title?: string;
  question?: string;
  brief?: ResearchBrief;
  chosenAngleId?: string | null;
}

/** Searching, reading every link and writing the brief can take a while. */
const SLOW_TIMEOUT_MS = 180_000;

const base = (id: string) => `/research/${encodeURIComponent(id)}`;
const sourcePath = (id: string, sourceId: string) => `${base(id)}/sources/${encodeURIComponent(sourceId)}`;

export const listResearch = (): Promise<ResearchSummary[]> => httpClient.get('/research');

export const createResearch = (input: { question: string; title?: string }): Promise<ResearchDetail> =>
  httpClient.post('/research', input);

export const getResearch = (id: string): Promise<ResearchDetail> => httpClient.get(base(id));

export const updateResearch = (id: string, patch: ResearchPatch): Promise<ResearchDetail> =>
  httpClient.patch(base(id), patch);

export const deleteResearch = (id: string): Promise<void> => httpClient.delete(base(id));

export const getResearchMarkdown = (id: string): Promise<{ markdown: string }> =>
  httpClient.get(`${base(id)}/markdown`);

export const listSearchEngines = (): Promise<SearchEngineOption[]> => httpClient.get('/research/engines');

export const importProjectResearch = (projectId: string): Promise<ResearchDetail> =>
  httpClient.post(`/research/import/${encodeURIComponent(projectId)}`);

export const addResearchSource = (id: string, input: string): Promise<ResearchSource> =>
  httpClient.post(`${base(id)}/sources`, { input }, { timeoutMs: SLOW_TIMEOUT_MS });

/** The backend only parses these bodies; browsers often leave `.md` files untyped. */
export function researchFileContentType(file: Pick<File, 'name' | 'type'>): string {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.md') || name.endsWith('.markdown')) return 'text/markdown';
  return 'text/plain';
}

/** Sends the raw bytes: PDFs are too large for the 1 MB JSON limit. */
export const uploadResearchFile = async (id: string, file: File): Promise<ResearchSource> => {
  const response = await fetch(`/backend${base(id)}/sources/file`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': researchFileContentType(file),
      'X-Source-Name': encodeURIComponent(file.name),
    },
    body: file,
  });
  if (!response.ok) {
    const detail: unknown = await response.json().catch(() => ({}));
    throw new Error(
      typeof detail === 'object' && detail !== null && 'message' in detail
        ? String((detail as { message: unknown }).message)
        : `No se pudo subir el archivo (${response.status}).`,
    );
  }
  return (await response.json()) as ResearchSource;
};

export const addSearchHits = (id: string, hits: SearchHit[]): Promise<ResearchSource[]> =>
  httpClient.post(`${base(id)}/sources/hits`, { hits }, { timeoutMs: SLOW_TIMEOUT_MS });

export const getResearchSource = (id: string, sourceId: string): Promise<ResearchSourceWithText> =>
  httpClient.get(sourcePath(id, sourceId));

export const setSourceIncluded = (id: string, sourceId: string, included: boolean): Promise<ResearchSource> =>
  httpClient.patch(sourcePath(id, sourceId), { included });

export const deleteResearchSource = (id: string, sourceId: string): Promise<void> =>
  httpClient.delete(sourcePath(id, sourceId));

export const refetchResearchSource = (id: string, sourceId: string): Promise<ResearchSource> =>
  httpClient.post(`${sourcePath(id, sourceId)}/refetch`, undefined, { timeoutMs: SLOW_TIMEOUT_MS });

export const searchForResearch = (
  id: string,
  input: { query: string; engine?: SearchEngineId; limit?: number },
): Promise<{ engine: SearchEngineId; hits: SearchHit[] }> =>
  httpClient.post(`${base(id)}/search`, input, { timeoutMs: 60_000 });

export const runResearch = (id: string): Promise<ResearchDetail> =>
  httpClient.post(`${base(id)}/run`, undefined, { timeoutMs: SLOW_TIMEOUT_MS });

export const factCheckResearch = (id: string): Promise<ResearchDetail> =>
  httpClient.post(`${base(id)}/factcheck`, undefined, { timeoutMs: SLOW_TIMEOUT_MS });

export const listResearchMessages = (id: string): Promise<ResearchMessage[]> =>
  httpClient.get(`${base(id)}/messages`);

export const askResearch = (
  id: string,
  question: string,
): Promise<{ question: ResearchMessage; answer: ResearchMessage }> =>
  httpClient.post(`${base(id)}/ask`, { question }, { timeoutMs: SLOW_TIMEOUT_MS });

export const linkResearchToProject = (id: string, projectId: string): Promise<ResearchDetail> =>
  httpClient.post(`${base(id)}/link`, { projectId });
