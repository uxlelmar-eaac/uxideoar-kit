import type { ScriptDraftTone } from '@/modules/studio/api/render-jobs.api';
import type {
  RewriteOp,
  ScriptBlock,
  ScriptBlockKind,
  ScriptStatus,
  ScriptSummary,
  VersionOrigin,
} from '../api/scripts.api';

export const SCRIPT_LIST_HREF = '/app/studio/guion';
export const scriptHref = (id: string) => `${SCRIPT_LIST_HREF}/${id}`;

export const SCRIPT_STATUS_LABEL: Record<ScriptStatus, string> = {
  DRAFT: 'Borrador',
  WRITING: 'Escribiendo…',
  READY: 'Listo',
  FAILED: 'Falló',
};

export const BLOCK_KIND_LABEL: Record<ScriptBlockKind, string> = {
  hook: 'Gancho',
  body: 'Desarrollo',
  cta: 'Cierre',
};

export const BLOCK_KIND_HINT: Record<ScriptBlockKind, string> = {
  hook: 'Lo que atrapa en los primeros segundos.',
  body: 'Una idea por bloque.',
  cta: 'Invita a seguir viendo.',
};

export const TONE_OPTIONS: Array<{ value: ScriptDraftTone; label: string }> = [
  { value: 'didactico', label: 'Didáctico' },
  { value: 'cercano', label: 'Cercano' },
  { value: 'directo', label: 'Directo' },
];

export const DURATION_OPTIONS = [10, 15, 30, 45, 60, 90, 120, 180] as const;

export const REWRITE_LABEL: Record<RewriteOp, string> = {
  shorten: 'Acortar',
  lengthen: 'Alargar',
  tone: 'Cambiar al tono elegido',
  simplify: 'Simplificar',
  hook: 'Más gancho',
};

export const VERSION_ORIGIN_LABEL: Record<VersionOrigin, string> = {
  manual: 'Guardada por ti',
  draft: 'Antes de escribir con IA',
  rewrite: 'Antes de una reescritura',
  chat: 'Antes de un cambio del chat',
  restore: 'Antes de restaurar',
};

/** Narration speed shared with the backend estimate. */
export const WORDS_PER_MINUTE = 150;

export const countWords = (text: string): number => text.trim().split(/\s+/).filter(Boolean).length;

export function estimateSeconds(text: string): number {
  const words = countWords(text);
  return words === 0 ? 0 : Math.max(1, Math.round((words / WORDS_PER_MINUTE) * 60));
}

export const toNarration = (blocks: readonly ScriptBlock[]): string =>
  blocks
    .map((block) => block.text.trim())
    .filter(Boolean)
    .join('\n\n');

export const formatSeconds = (seconds: number): string =>
  seconds >= 60 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} min` : `${seconds} s`;

export function scriptSubtitle(script: ScriptSummary): string {
  const parts = [SCRIPT_STATUS_LABEL[script.status]];
  if (script.wordCount > 0) parts.push(`${script.wordCount} palabras · ${formatSeconds(script.estimatedSeconds)}`);
  if (script.research) parts.push(`De «${script.research.title}»`);
  if (script.projectCount > 0) parts.push(script.projectCount === 1 ? 'En 1 video' : `En ${script.projectCount} videos`);
  return parts.join(' · ');
}

/** Next free `bN` id for a new block. */
export function nextBlockId(blocks: readonly ScriptBlock[]): string {
  const max = blocks.reduce((top, block) => {
    const n = Number(block.id.replace(/^b/, ''));
    return Number.isFinite(n) && n > top ? n : top;
  }, 0);
  return `b${max + 1}`;
}

/** `F3` style label of a brief fact: its 1-based place in the brief. */
export const factLabel = (index: number): string => `F${index + 1}`;

/** The chat's «make it shorter» idea, sized to the script's own target. */
export const shortenSuggestion = (targetSeconds: number | null | undefined): string => {
  const target = targetSeconds ?? 60;
  if (target > 30) return 'Acórtalo para que dure 30 segundos';
  if (target > 15) return 'Acórtalo para que dure 15 segundos';
  return `Ajústalo para que quepa en ${target} segundos`;
};
