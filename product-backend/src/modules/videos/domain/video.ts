import { z } from 'zod';
import { extractJsonObject } from '../../research/domain/research-brief';
import { RENDER_TEMPLATES } from '../../render/domain/render-template';

export const TITLE_MAX_CHARS = 120;
export const MAX_CUTS = 20;
export const MAX_FORMATS = RENDER_TEMPLATES.length;

export const PUBLISH_PLATFORMS = [
  'youtube',
  'tiktok',
  'reels',
  'linkedin',
] as const;
export type PublishPlatform = (typeof PUBLISH_PLATFORMS)[number];

export class VideoRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'VideoRuleError';
  }
}

const TEMPLATE_IDS = RENDER_TEMPLATES.map(template => template.id) as string[];

export const isTemplateId = (value: string): boolean =>
  TEMPLATE_IDS.includes(value);

/** Unique known template ids, in catalog order. */
export function assertFormats(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    value.some(item => typeof item !== 'string' || !isTemplateId(item))
  ) {
    throw new VideoRuleError('INVALID_FORMATS', 'Elige formatos del catálogo.');
  }
  return TEMPLATE_IDS.filter(id => value.includes(id));
}

export interface PublishChapter {
  atMs: number;
  title: string;
}

export interface PlatformCopy {
  title: string;
  description: string;
  hashtags: string[];
  /** YouTube chapters; the first one starts at 0. */
  chapters: PublishChapter[];
}

export type VideoPublish = Partial<Record<PublishPlatform, PlatformCopy>>;

const hashtag = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .transform(tag =>
    tag.startsWith('#') ? tag : `#${tag.replace(/\s+/g, '')}`,
  );

const copySchema = z.object({
  title: z.string().trim().max(200).default(''),
  description: z.string().trim().max(5000).default(''),
  hashtags: z.array(hashtag).max(30).default([]),
  chapters: z
    .array(
      z.object({
        atMs: z.number().int().min(0),
        title: z.string().trim().min(1).max(100),
      }),
    )
    .max(40)
    .default([]),
});

const publishSchema = z.object({
  youtube: copySchema.optional(),
  tiktok: copySchema.optional(),
  reels: copySchema.optional(),
  linkedin: copySchema.optional(),
});

export function parsePublish(value: unknown): VideoPublish {
  const parsed = publishSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : {};
}

export function assertPublish(value: unknown): VideoPublish {
  const parsed = publishSchema.safeParse(value ?? {});
  if (!parsed.success)
    throw new VideoRuleError(
      'INVALID_PUBLISH',
      'Los textos de publicación no tienen la forma esperada.',
    );
  return parsed.data;
}

/** One piece of the video timeline: the opening card or a scene. */
export interface TimelineScene {
  index: number;
  text: string;
  backgroundId: number | null;
  startMs: number;
  endMs: number;
  motion?: string;
  transition?: string;
}

export interface PromptText {
  system: string;
  user: string;
}

const clock = (ms: number): string => {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

const timelineLines = (scenes: readonly TimelineScene[]): string =>
  scenes
    .map(
      scene =>
        `[${scene.index}] ${clock(scene.startMs)}–${clock(scene.endMs)} ${scene.text}`,
    )
    .join('\n');

const PLATFORM_BRIEF: Record<PublishPlatform, string> = {
  youtube:
    'YouTube: título de máximo 70 caracteres con la palabra clave al inicio, descripción de 3 a 5 frases ' +
    'que resuma el valor del video, de 3 a 6 hashtags y capítulos: elige de 3 a 8 escenas donde empieza ' +
    'una parte nueva y ponles un título corto. El primer capítulo es la escena 0.',
  tiktok:
    'TikTok: sin título largo (deja "title" con un gancho de máximo 50 caracteres), descripción de una o ' +
    'dos frases con tono cercano y de 4 a 8 hashtags, mezcla de amplios y de nicho. Sin capítulos.',
  reels:
    'Instagram Reels: "title" con un gancho de máximo 50 caracteres, descripción de dos o tres frases con ' +
    'una llamada a guardar o compartir y de 5 a 10 hashtags. Sin capítulos.',
  linkedin:
    'LinkedIn: "title" profesional de máximo 80 caracteres, descripción de 3 a 4 frases con el aprendizaje ' +
    'o beneficio para el trabajo y una pregunta al final para abrir conversación, y de 3 a 5 hashtags. Sin capítulos.',
};

export function buildPublishPrompt(input: {
  title: string;
  platform: PublishPlatform;
  scenes: readonly TimelineScene[];
}): PromptText {
  return {
    system:
      'Eres editor de redes para videos en español de México. Respondes solo con un objeto JSON, sin texto alrededor.',
    user:
      `Tema: ${input.title}\n` +
      `Escenas del video con su tiempo:\n${timelineLines(input.scenes)}\n\n` +
      `${PLATFORM_BRIEF[input.platform]}\n` +
      'Formato: {"title":"...","description":"...","hashtags":["#..."],"chapters":[{"scene":0,"title":"..."}]}',
  };
}

/** The model names chapters by scene; times come from the timeline, never from the model. */
export function parsePublishReply(
  raw: string,
  platform: PublishPlatform,
  scenes: readonly TimelineScene[],
): PlatformCopy | null {
  const object = extractJsonObject(raw) as Record<string, unknown> | null;
  if (!object || typeof object !== 'object') return null;
  const rawChapters = Array.isArray(object.chapters) ? object.chapters : [];
  const chapters: PublishChapter[] =
    platform !== 'youtube'
      ? []
      : rawChapters
          .map(item => item as { scene?: unknown; title?: unknown })
          .map(item => ({
            scene: scenes.find(scene => scene.index === Number(item.scene)),
            title: typeof item.title === 'string' ? item.title.trim() : '',
          }))
          .filter(item => item.scene !== undefined && item.title.length > 0)
          .map(item => ({
            atMs: item.scene!.startMs,
            title: item.title.slice(0, 100),
          }))
          .sort((left, right) => left.atMs - right.atMs)
          .filter(
            (item, index, all) =>
              index === 0 || item.atMs !== all[index - 1].atMs,
          );
  if (chapters.length > 0) chapters[0] = { ...chapters[0], atMs: 0 };
  const parsed = copySchema.safeParse({ ...object, chapters });
  if (!parsed.success) return null;
  return parsed.data.title || parsed.data.description ? parsed.data : null;
}

/** YouTube description with its chapter list, ready to paste. */
export function youtubeDescription(copy: PlatformCopy): string {
  const chapters = copy.chapters
    .map(chapter => `${clock(chapter.atMs)} ${chapter.title}`)
    .join('\n');
  return [copy.description, chapters, copy.hashtags.join(' ')]
    .filter(Boolean)
    .join('\n\n');
}

export interface CutProposal {
  title: string;
  startMs: number;
  endMs: number;
  reason: string;
}

export const CUT_MIN_MS = 8_000;
export const CUT_MAX_MS = 60_000;

export function buildCutsPrompt(input: {
  title: string;
  scenes: readonly TimelineScene[];
  count: number;
}): PromptText {
  return {
    system:
      'Eres editor de video para redes. Eliges fragmentos que funcionan solos como shorts. Respondes solo con JSON.',
    user:
      `Video: ${input.title}\nEscenas con su tiempo:\n${timelineLines(input.scenes)}\n\n` +
      `Propón hasta ${input.count} cortes de ${CUT_MIN_MS / 1000} a ${CUT_MAX_MS / 1000} segundos. ` +
      'Cada corte empieza en una escena y termina al final de otra (o la misma), arranca con un gancho y ' +
      'se entiende sin el resto. Da un título corto y el motivo en una frase.\n' +
      'Formato: {"cuts":[{"from":1,"to":3,"title":"...","reason":"..."}]}',
  };
}

/** Cuts snap to scene boundaries and to the length limits; overlapping duplicates are dropped. */
export function parseCutsReply(
  raw: string,
  scenes: readonly TimelineScene[],
): CutProposal[] {
  const object = extractJsonObject(raw) as { cuts?: unknown } | null;
  const items = Array.isArray(object?.cuts) ? object.cuts : [];
  const byIndex = new Map(scenes.map(scene => [scene.index, scene]));
  const proposals: CutProposal[] = [];
  for (const item of items as Array<Record<string, unknown>>) {
    const from = byIndex.get(Number(item.from));
    const to = byIndex.get(Number(item.to ?? item.from));
    if (!from || !to || to.endMs <= from.startMs) continue;
    const startMs = from.startMs;
    const endMs = Math.min(to.endMs, startMs + CUT_MAX_MS);
    if (endMs - startMs < Math.min(CUT_MIN_MS, scenes.at(-1)!.endMs)) continue;
    if (proposals.some(cut => cut.startMs === startMs && cut.endMs === endMs))
      continue;
    proposals.push({
      title: (typeof item.title === 'string' && item.title.trim()
        ? item.title.trim()
        : from.text
      ).slice(0, 80),
      startMs,
      endMs,
      reason:
        typeof item.reason === 'string' ? item.reason.trim().slice(0, 300) : '',
    });
    if (proposals.length >= MAX_CUTS) break;
  }
  return proposals;
}

export const DEFAULT_COVER_PROMPT_SUFFIX =
  'portada para video, composición limpia con espacio para un título, alto contraste, sin texto';

export function coverImagePrompt(
  title: string,
  scenes: readonly TimelineScene[],
  prompt?: string,
): string {
  const base =
    prompt?.trim() ||
    `${title}. ${scenes.find(scene => scene.index === 1)?.text ?? ''}`;
  return `${base.slice(0, 700)}. ${DEFAULT_COVER_PROMPT_SUFFIX}`;
}
