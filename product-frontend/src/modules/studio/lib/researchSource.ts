/** Where the script draft takes its facts from. */
export type ResearchSource =
  | { kind: 'project' }
  | { kind: 'library'; projectId: string; label: string; markdown: string }
  | { kind: 'upload'; label: string; markdown: string };

export const PROJECT_RESEARCH: ResearchSource = { kind: 'project' };

/** Text handed to the draft instead of running a new research, or null to research here. */
export function researchMarkdownOf(source: ResearchSource): string | null {
  return source.kind === 'project' ? null : source.markdown;
}

export function researchSourceLabel(source: ResearchSource): string {
  if (source.kind === 'project') return 'Investigación de este proyecto';
  if (source.kind === 'library') return `Investigación de «${source.label}»`;
  return `Archivo subido: ${source.label}`;
}

const UPLOAD_EXTENSIONS = /\.(txt|md|markdown)$/i;

export const RESEARCH_UPLOAD_ACCEPT = 'text/plain,text/markdown,.txt,.md,.markdown';

export function isResearchUpload(file: File): boolean {
  return file.type === 'text/plain' || file.type === 'text/markdown' || UPLOAD_EXTENSIONS.test(file.name);
}
