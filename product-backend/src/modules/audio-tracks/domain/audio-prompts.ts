import { z } from 'zod';
import type { ScriptPrompt } from '../../render/domain/script-draft';
import { extractJsonObject } from '../../research/domain/research-brief';
import {
  MAX_MUSIC_SECTIONS,
  MAX_SFX_CUES,
  MUSIC_SECTION_MAX_MS,
  MUSIC_SECTION_MIN_MS,
  type MusicPlan,
  type TrackBlock,
} from './audio-track';
import { plainNarration } from './narration-markup';

/** Prompts that read a script and propose its music and sound effects, and the parsing of the answers. */

const SYSTEM_BASE =
  'Eres diseñador de sonido de videos cortos narrados en español. ' +
  'Respondes solo con JSON válido, sin texto antes ni después.';

const KIND_LABEL: Record<TrackBlock['kind'], string> = { hook: 'gancho', body: 'desarrollo', cta: 'cierre' };

export interface TimedBlock {
  readonly block: TrackBlock;
  readonly durationMs: number;
}

const blockLines = (timed: readonly TimedBlock[]): string =>
  timed
    .map(
      ({ block, durationMs }, index) =>
        `[${index + 1}] (${KIND_LABEL[block.kind]}, ${(durationMs / 1000).toFixed(1)} s) ${plainNarration(block.text)}`,
    )
    .join('\n');

export function buildMusicPlanPrompt(input: {
  title: string;
  tone: string;
  blocks: readonly TimedBlock[];
}): ScriptPrompt {
  return {
    system: SYSTEM_BASE,
    user: [
      `Video: «${input.title}». Tono del guion: ${input.tone}.`,
      'Bloques numerados con su duración narrada:',
      blockLines(input.blocks),
      '',
      'Propón la música de fondo que acompaña la narración sin taparla.',
      `Devuelve {"prompt": "estilo global en inglés, máx. 300 caracteres", "instrumental": true, ` +
        `"sections": [{"block": 1, "label": "nombre corto", "style": "estilo local en inglés"}]}.`,
      `Una sección por bloque o por grupo de bloques seguidos, máximo ${MAX_MUSIC_SECTIONS}, en orden.`,
      'Instrumental salvo que el tono pida voces. Nada de letras.',
    ].join('\n'),
  };
}

const modelPlanSchema = z.object({
  prompt: z.string().default(''),
  instrumental: z.boolean().default(true),
  sections: z
    .array(
      z.object({
        block: z.coerce.number().int().optional(),
        label: z.string().default(''),
        style: z.string().default(''),
      }),
    )
    .default([]),
});

/**
 * Model plan -> stored plan. Each section starts at its block and lasts until
 * the next section's block, so the music follows the narration's real timing.
 */
export function parseMusicPlan(raw: string, timed: readonly TimedBlock[]): MusicPlan | null {
  const parsed = modelPlanSchema.safeParse(extractJsonObject(raw));
  if (!parsed.success || timed.length === 0) return null;
  const starts: Array<{ index: number; label: string; style: string }> = [];
  parsed.data.sections.forEach((section, order) => {
    const index = clampIndex(section.block, order, timed.length);
    const previous = starts.at(-1);
    if (starts.length < MAX_MUSIC_SECTIONS && (!previous || index > previous.index)) {
      starts.push({ index, label: section.label, style: section.style });
    }
  });
  const sections = (starts.length > 0 ? starts : [{ index: 0, label: 'Fondo', style: '' }]).map((section, order, all) => {
    const startIndex = order === 0 ? 0 : section.index;
    const endIndex = all[order + 1]?.index ?? timed.length;
    const durationMs = timed.slice(startIndex, endIndex).reduce((sum, item) => sum + item.durationMs, 0);
    return {
      id: `m${order + 1}`,
      blockId: timed[startIndex]?.block.id ?? null,
      label: section.label.trim().slice(0, 60) || `Sección ${order + 1}`,
      style: section.style.trim().slice(0, 200),
      durationMs: Math.min(MUSIC_SECTION_MAX_MS, Math.max(MUSIC_SECTION_MIN_MS, Math.round(durationMs))),
    };
  });
  return { prompt: parsed.data.prompt.trim().slice(0, 500), instrumental: parsed.data.instrumental, sections };
}

/** The model numbers blocks from 1; a missing or wild number keeps the section's order. */
const clampIndex = (block: number | undefined, order: number, count: number): number => {
  const index = block === undefined ? order : block - 1;
  return Math.min(count - 1, Math.max(0, index));
};

export function buildSfxPrompt(input: { title: string; blocks: readonly TimedBlock[] }): ScriptPrompt {
  return {
    system: SYSTEM_BASE,
    user: [
      `Video: «${input.title}». Bloques numerados con su duración narrada:`,
      blockLines(input.blocks),
      '',
      'Sugiere efectos de sonido breves que refuercen momentos concretos (transiciones, golpes, ambientes).',
      'Pocos y con intención: como mucho uno por bloque, ninguno si el bloque no lo pide.',
      `Devuelve {"effects": [{"block": 1, "prompt": "descripción en inglés", "seconds": 1.5, "at": 0.0}]}.`,
      '`at` es el segundo dentro del bloque donde suena; `seconds` entre 0.5 y 6.',
    ].join('\n'),
  };
}

const modelSfxSchema = z.object({
  effects: z
    .array(
      z.object({
        block: z.coerce.number().int(),
        prompt: z.string(),
        seconds: z.coerce.number().optional(),
        at: z.coerce.number().optional(),
      }),
    )
    .default([]),
});

export interface SuggestedSfx {
  blockId: string;
  prompt: string;
  durationMs: number | null;
  offsetMs: number;
}

export function parseSfxSuggestions(raw: string, timed: readonly TimedBlock[]): SuggestedSfx[] {
  const parsed = modelSfxSchema.safeParse(extractJsonObject(raw));
  if (!parsed.success) return [];
  return parsed.data.effects
    .flatMap((effect): SuggestedSfx[] => {
      const target = timed[effect.block - 1];
      const prompt = effect.prompt.trim().slice(0, 300);
      if (!target || prompt.length < 3) return [];
      const seconds = effect.seconds && effect.seconds >= 0.5 ? Math.min(6, effect.seconds) : null;
      const at = Math.max(0, Math.min(effect.at ?? 0, target.durationMs / 1000));
      return [
        {
          blockId: target.block.id,
          prompt,
          durationMs: seconds === null ? null : Math.round(seconds * 1000),
          offsetMs: Math.round(at * 1000),
        },
      ];
    })
    .slice(0, MAX_SFX_CUES);
}
