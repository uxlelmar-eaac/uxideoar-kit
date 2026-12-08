import type { StyleCard, StylePhase, StyleStage } from './style-card';
import { isStylePhase } from './style-card';
import { isSceneKind, type SceneKind } from '../../render/domain/scene-kind';
import { isVisualStyleId } from '../../render/domain/visual-style';

export class StyleCardValidationError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'StyleCardValidationError';
  }
}

const ID_RE = /^[a-z][a-z0-9-]{1,62}$/;

const LOOKS = new Set(['plano', 'barra', 'fijo', 'mono', 'calido']);
const TONES = new Set(['didactico', 'cercano', 'directo']);

/** Rejects cards that would break the studio or shadow a built-in badly. */
export function assertStyleCardShape(
  raw: unknown,
  options: { readonly allowMetaWithoutStages?: boolean } = {},
): StyleCard {
  if (!raw || typeof raw !== 'object') {
    throw new StyleCardValidationError('card_invalid', 'Card must be an object.');
  }
  const card = raw as Record<string, unknown>;
  const id = String(card.id ?? '');
  if (!ID_RE.test(id)) {
    throw new StyleCardValidationError(
      'id_invalid',
      'Id must be kebab-case lowercase (2–63 chars).',
    );
  }
  const title = String(card.title ?? '').trim();
  const description = String(card.description ?? '').trim();
  const skill = String(card.skill ?? id).trim();
  if (title.length < 2 || description.length < 8) {
    throw new StyleCardValidationError(
      'copy_short',
      'Title and description are required.',
    );
  }

  const defaultsRaw = (card.defaults ?? {}) as Record<string, unknown>;
  const defaultTone = String(defaultsRaw.defaultTone ?? 'didactico');
  const defaultLookId = String(defaultsRaw.defaultLookId ?? 'plano');
  if (!TONES.has(defaultTone) || !LOOKS.has(defaultLookId)) {
    throw new StyleCardValidationError(
      'defaults_invalid',
      'Invalid default tone or look.',
    );
  }
  const defaultVisualStyleId = defaultsRaw.defaultVisualStyleId;
  if (defaultVisualStyleId != null && !isVisualStyleId(defaultVisualStyleId)) {
    throw new StyleCardValidationError(
      'defaults_invalid',
      'Invalid default visual style.',
    );
  }

  const defaultSceneKinds = defaultsRaw.defaultSceneKinds;
  if (
    defaultSceneKinds != null &&
    (!Array.isArray(defaultSceneKinds) || !defaultSceneKinds.every(isSceneKind))
  ) {
    throw new StyleCardValidationError(
      'defaults_invalid',
      'Invalid default scene kinds.',
    );
  }

  const stages = parseStages(card.stages ?? card['etapas']);
  if (!options.allowMetaWithoutStages && stages.length === 0) {
    throw new StyleCardValidationError(
      'stages_required',
      'A video style needs at least one stage.',
    );
  }

  const videoStage = stages.find((e) => e.name.toLowerCase() === 'video');
  if (videoStage && /borrador|_draft|render\*/i.test(videoStage.readyKey)) {
    throw new StyleCardValidationError(
      'video_ready_draft',
      'The Video stage cannot point at draft outputs.',
    );
  }

  const voiceRaw = card.voice ?? card['voz'];
  let voice: StyleCard['voice'];
  if (voiceRaw === false) {
    voice = false;
  } else if (voiceRaw && typeof voiceRaw === 'object') {
    const voiceObj = voiceRaw as Record<string, unknown>;
    const own = voiceObj.ownLabel ?? voiceObj['propia'];
    voice = own ? { ownLabel: String(own) } : undefined;
  }

  const batchRaw = card.batch ?? card['lote'];
  const batch =
    batchRaw && typeof batchRaw === 'object'
      ? {
          prefix: String(
            (batchRaw as Record<string, unknown>).prefix ??
              (batchRaw as Record<string, unknown>)['prefijo'] ??
              '',
          ),
        }
      : undefined;

  return {
    id,
    title,
    description,
    skill,
    icon: String(card.icon ?? 'claqueta'),
    stages: stages.length > 0 ? stages : undefined,
    voice,
    batch,
    owned: card.owned === true || card['tuya'] === true,
    defaults: {
      preferredFormatId: String(defaultsRaw.preferredFormatId ?? 'youtube'),
      defaultTone: defaultTone as StyleCard['defaults']['defaultTone'],
      defaultLookId: defaultLookId as StyleCard['defaults']['defaultLookId'],
      voiceRecommended: defaultsRaw.voiceRecommended !== false,
      templateHint:
        typeof defaultsRaw.templateHint === 'string'
          ? defaultsRaw.templateHint
          : undefined,
      ...(defaultVisualStyleId == null ? {} : { defaultVisualStyleId }),
      ...(defaultSceneKinds == null
        ? {}
        : { defaultSceneKinds: [...new Set(defaultSceneKinds as SceneKind[])] }),
    },
    scriptSystemExtra: String(
      card.scriptSystemExtra ??
        'Write clear scripts in neutral Mexican Spanish.',
    ),
  };
}

/** Maps legacy Spanish phase ids to the English StylePhase vocabulary. */
const PHASE_ALIASES: Record<string, StylePhase> = {
  idea: 'idea',
  script: 'script',
  sound: 'sound',
  video: 'video',
  delivery: 'delivery',
  guion: 'script',
  sonido: 'sound',
  entrega: 'delivery',
};

function parseStages(value: unknown): StyleStage[] {
  if (!Array.isArray(value)) return [];
  return value.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw new StyleCardValidationError(
        'stage_invalid',
        `Stage ${index} is invalid.`,
      );
    }
    const stage = item as Record<string, unknown>;
    const rawPhase = String(stage.phase ?? stage['fase'] ?? '');
    const phase = PHASE_ALIASES[rawPhase] ?? rawPhase;
    if (!isStylePhase(phase)) {
      throw new StyleCardValidationError(
        'phase_invalid',
        `Invalid phase on stage ${index}: ${rawPhase}`,
      );
    }
    const readyKey = String(
      stage.readyKey ?? stage['listoKey'] ?? '',
    ).trim();
    const name = String(stage.name ?? stage['nombre'] ?? '').trim();
    if (!readyKey || !name) {
      throw new StyleCardValidationError(
        'stage_fields',
        `Stage ${index} needs name and readyKey.`,
      );
    }
    const waitHint =
      typeof stage.waitHint === 'string'
        ? stage.waitHint
        : typeof stage['espera'] === 'string'
          ? (stage['espera'] as string)
          : undefined;
    return {
      name,
      readyKey,
      phase: phase as StylePhase,
      waitHint,
      copyable:
        stage.copyable === true || stage['copiar'] === true
          ? true
          : undefined,
    };
  });
}

/** Playbook must mention both formats. */
export function assertSkillMentionsFormato(markdown: string): void {
  const lower = markdown.toLowerCase();
  if (!lower.includes('vertical') || !lower.includes('horizontal')) {
    throw new StyleCardValidationError(
      'skill_formato',
      'Playbook must mention vertical and horizontal format.',
    );
  }
}
