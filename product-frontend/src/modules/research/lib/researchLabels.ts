import type {
  BriefEngine,
  FactVerdict,
  ResearchSource,
  ResearchSourceKind,
  ResearchStatus,
  ResearchSummary,
  SearchEngineId,
  SearchHitOrigin,
} from '../api/research.api';

export const SOURCE_KIND_LABEL: Record<ResearchSourceKind, string> = {
  URL: 'Página web',
  YOUTUBE: 'Video de YouTube',
  FILE: 'Archivo',
  NOTE: 'Nota',
  SEARCH: 'Resultado de búsqueda',
};

export const RESEARCH_STATUS_LABEL: Record<ResearchStatus, string> = {
  DRAFT: 'Borrador',
  RUNNING: 'Investigando…',
  READY: 'Lista',
  FAILED: 'Falló',
};

export const BRIEF_ENGINE_NOTE: Record<BriefEngine, string> = {
  llm: 'Brief escrito por tu modelo de IA.',
  'local-llm': 'Brief escrito por tu modelo local.',
  extractive:
    'Brief extractivo: frases tomadas tal cual de tus fuentes, sin modelo de IA. Conecta un modelo en IA para obtener ángulos.',
};

export const SEARCH_ENGINE_LABEL: Record<SearchEngineId, string> = {
  local: 'Investigador local (sin clave)',
  tavily: 'Tavily (tu clave)',
};

export const HIT_ORIGIN_LABEL: Record<SearchHitOrigin, string> = {
  wikipedia: 'Wikipedia',
  duckduckgo: 'DuckDuckGo',
  searxng: 'SearXNG',
  tavily: 'Tavily',
};

export const VERDICT_LABEL: Record<FactVerdict, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  supported: { label: 'Respaldado', tone: 'success' },
  unsupported: { label: 'Sin respaldo', tone: 'danger' },
  disputed: { label: 'En disputa', tone: 'warning' },
};

export function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function hostOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** Second line of a source row: where it comes from, or why it failed. */
export function sourceSubtitle(source: Pick<ResearchSource, 'kind' | 'url' | 'status' | 'error'>): string {
  if (source.status === 'FAILED') return source.error ?? 'No se pudo leer';
  if (source.status === 'PENDING') return 'Leyendo…';
  return hostOf(source.url) ?? SOURCE_KIND_LABEL[source.kind];
}

/** Second line of a research row in the list. */
export function researchSubtitle(research: Pick<ResearchSummary, 'status' | 'sourceCount' | 'projectCount'>): string {
  const parts = [RESEARCH_STATUS_LABEL[research.status], countLabel(research.sourceCount, 'fuente', 'fuentes')];
  if (research.projectCount > 0) parts.push(countLabel(research.projectCount, 'video', 'videos'));
  return parts.join(' · ');
}
