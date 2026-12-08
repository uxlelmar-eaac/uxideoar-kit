/**
 * How the library sorts itself without spending the user's key: who made a
 * file, a short readable name, and tags read from its prompt and its use.
 */
import { AssetRuleViolationError } from './asset';

export const ASSET_ORIGINS = ['upload', 'ai_image', 'ai_clip', 'anim_clip', 'voice', 'music', 'sfx', 'mix'] as const;
export type AssetOrigin = (typeof ASSET_ORIGINS)[number];

export const isAssetOrigin = (value: unknown): value is AssetOrigin =>
  typeof value === 'string' && (ASSET_ORIGINS as readonly string[]).includes(value);

export const MAX_TITLE_LENGTH = 120;
export const MAX_TAGS = 12;
export const MAX_TAG_LENGTH = 32;
export const MAX_FOLDER_NAME = 60;
export const MAX_AUTO_TAGS = 6;
export const MAX_BULK = 200;

/** Generated files carry a fixed name pattern; anything else was uploaded. */
export const originFromName = (name: string, kind: string): AssetOrigin => {
  if (kind === 'VIDEO' && / animada\.mp4$/.test(name)) return 'ai_clip';
  if (kind === 'VIDEO' && /^escena-animada-/.test(name)) return 'anim_clip';
  if (kind === 'IMAGE' && /^background illustration/i.test(name)) return 'ai_image';
  if (kind === 'AUDIO') {
    if (/^(narracion|toma|voz)-/.test(name)) return 'voice';
    if (/^musica-/.test(name)) return 'music';
    if (/^efecto-/.test(name)) return 'sfx';
    if (/^(fondo|mezcla)-/.test(name)) return 'mix';
  }
  return 'upload';
};

/** Boilerplate the generators put in front of the subject. */
const PROMPT_LEAD = [
  /^background illustration for\s+/i,
  /^animate this image as a short cinematic shot:\s*/i,
  /^(narracion|toma|voz|musica|efecto|fondo|mezcla)-/i,
];
/** Tail the generators append after the subject. */
const PROMPT_TAIL = /\.\s*(no text|camera:|keep the composition|style:).*$/is;

const SCENE_PART = /\bscene:\s*([^.]+)/i;

/** Generated file names were cut at this many characters, often mid-word. */
const GENERATED_NAME_LENGTH = 40;

const STOPWORDS = new Set(
  (
    'a al ante con contra de del desde el en entre es esta este hacia hasta la las lo los para por que se sin sobre su sus un una uno unos unas y o u ' +
    'the a an and or of for in on at to with by from into over under is are this that these those its it as no not only ' +
    'background illustration scene image shot cinematic style video slow camera natural subtle motion animate keep text letters captions watermarks ' +
    'narracion toma voz musica efecto fondo mezcla animada pista audio'
  ).split(' '),
);

const titleCase = (text: string): string => (text ? text[0].toLocaleUpperCase('es') + text.slice(1) : text);

/**
 * The subject of a prompt or a generated name, in a few words: the scene part
 * of a scene still, else what follows the boilerplate. Dashes of slugs become spaces.
 */
export const smartName = (source: string, maxWords = 7): string => {
  const withoutExtension = source.replace(/\.(png|jpe?g|webp|mp3|wav|mp4|webm)$/i, '');
  const scene = SCENE_PART.exec(withoutExtension)?.[1];
  let text = scene ?? withoutExtension;
  for (const lead of PROMPT_LEAD) text = text.replace(lead, '');
  const cutWord =
    !scene &&
    withoutExtension !== source &&
    (text.length >= GENERATED_NAME_LENGTH || withoutExtension.length === GENERATED_NAME_LENGTH) &&
    !/[-_ ]$/.test(text);
  text = text.replace(PROMPT_TAIL, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const all = text.split(' ').filter(Boolean);
  if (cutWord && all.length > 1) all.pop();
  const words = all.slice(0, maxWords);
  while (words.length > 1 && STOPWORDS.has(words[words.length - 1].toLocaleLowerCase('es'))) words.pop();
  return titleCase(words.join(' ').replace(/[.,;:]+$/, ''));
};

const ORIGIN_TAG: Record<AssetOrigin, string | null> = {
  upload: 'subido',
  ai_image: 'ia',
  ai_clip: 'animado',
  anim_clip: 'animación',
  voice: 'voz',
  music: 'música',
  sfx: 'efecto',
  mix: 'mezcla',
};

/** One tag as stored: lower case, single spaces, no punctuation at the ends. */
export const normalizeTag = (raw: string): string =>
  raw
    .toLocaleLowerCase('es')
    .replace(/[^\p{L}\p{N} -]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TAG_LENGTH);

/**
 * Free tags: the origin, then the most telling words of the prompt (or of the
 * generated name), longest first so «abraham» beats «dios».
 */
export const autoTags = (params: { origin: AssetOrigin; prompt: string | null; name: string }): string[] => {
  const source = params.prompt ? smartName(params.prompt, 40) : params.origin === 'upload' ? '' : smartName(params.name, 40);
  const words = source
    .normalize('NFC')
    .split(/[^\p{L}\p{N}]+/u)
    .map(normalizeTag)
    .filter((word) => word.length >= 4 && !STOPWORDS.has(word) && !/^\d+$/.test(word));
  const unique = [...new Set(words)].sort((a, b) => b.length - a.length).slice(0, MAX_AUTO_TAGS - 1);
  const origin = ORIGIN_TAG[params.origin];
  return [...(origin ? [origin] : []), ...unique];
};

export interface AssetPatch {
  readonly title?: string | null;
  readonly favorite?: boolean;
  readonly tags?: string[];
  readonly folderId?: string | null;
}

const fail = (code: string, message: string): never => {
  throw new AssetRuleViolationError(code, message);
};

export const assertTags = (tags: unknown): string[] => {
  if (!Array.isArray(tags)) fail('asset_tags_invalid', 'Las etiquetas deben ser una lista.');
  const clean = [...new Set((tags as unknown[]).filter((tag): tag is string => typeof tag === 'string').map(normalizeTag))].filter(
    (tag) => tag.length > 0,
  );
  if (clean.length > MAX_TAGS) fail('asset_tags_too_many', `Un archivo tiene como máximo ${MAX_TAGS} etiquetas.`);
  return clean;
};

/** A PATCH body: only the fields sent change; an empty title goes back to the automatic name. */
export const assertAssetPatch = (body: Record<string, unknown>): AssetPatch => {
  const patch: { -readonly [K in keyof AssetPatch]: AssetPatch[K] } = {};
  if ('title' in body) {
    const title = body.title;
    if (title !== null && typeof title !== 'string') fail('asset_title_invalid', 'El nombre debe ser texto.');
    const trimmed = typeof title === 'string' ? title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_LENGTH) : '';
    patch.title = trimmed.length > 0 ? trimmed : null;
  }
  if ('favorite' in body) {
    if (typeof body.favorite !== 'boolean') fail('asset_favorite_invalid', 'Favorito debe ser sí o no.');
    patch.favorite = body.favorite as boolean;
  }
  if ('tags' in body) patch.tags = assertTags(body.tags);
  if ('folderId' in body) {
    const folderId = body.folderId;
    if (folderId !== null && (typeof folderId !== 'string' || folderId.length === 0)) {
      fail('asset_folder_invalid', 'La carpeta no es válida.');
    }
    patch.folderId = folderId as string | null;
  }
  return patch;
};

export const assertFolderName = (raw: unknown): string => {
  const name = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (name.length === 0) fail('asset_folder_name', 'La carpeta necesita un nombre.');
  if (name.length > MAX_FOLDER_NAME) fail('asset_folder_name', `El nombre de la carpeta llega a ${MAX_FOLDER_NAME} caracteres.`);
  return name;
};

export const BULK_ACTIONS = ['move', 'favorite', 'unfavorite', 'tag', 'untag', 'delete'] as const;
export type BulkAction = (typeof BULK_ACTIONS)[number];

export interface BulkRequest {
  readonly ids: number[];
  readonly action: BulkAction;
  readonly folderId: string | null;
  readonly tags: string[];
}

export const assertBulk = (body: Record<string, unknown>): BulkRequest => {
  const ids = Array.isArray(body.ids)
    ? [...new Set(body.ids.filter((id): id is number => Number.isInteger(id) && (id as number) > 0))]
    : [];
  if (ids.length === 0) fail('asset_bulk_empty', 'Elige al menos un archivo.');
  if (ids.length > MAX_BULK) fail('asset_bulk_too_many', `Como máximo ${MAX_BULK} archivos a la vez.`);
  const action = body.action;
  if (typeof action !== 'string' || !(BULK_ACTIONS as readonly string[]).includes(action)) {
    fail('asset_bulk_action', 'Acción desconocida.');
  }
  const folderId = typeof body.folderId === 'string' && body.folderId.length > 0 ? body.folderId : null;
  const tags = action === 'tag' || action === 'untag' ? assertTags(body.tags ?? []) : [];
  if ((action === 'tag' || action === 'untag') && tags.length === 0) fail('asset_bulk_tags', 'Escribe al menos una etiqueta.');
  return { ids, action: action as BulkAction, folderId, tags };
};
