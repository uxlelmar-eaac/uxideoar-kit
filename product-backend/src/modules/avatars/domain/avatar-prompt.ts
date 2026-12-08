import type { Avatar } from '@prisma/client';
import { shotSpec } from './avatar-shot-catalog';

/** Plain backdrop the shot is generated on, so the matte and the halo cleanup know its colour. */
export const CHROMA_GREEN = '#00B140';
export const CHROMA_MAGENTA = '#D400D4';

/** Green unless the character itself is green; then magenta. */
export const backdropFor = (description: string): string =>
  /\b(verde|green|lima|esmeralda)\b/i.test(description)
    ? CHROMA_MAGENTA
    : CHROMA_GREEN;

const KIND_STYLE: Record<string, string> = {
  realistic: 'photorealistic person',
  illustrated: 'illustrated character',
  '3d': '3D rendered character',
  mascot: 'mascot character',
  object: 'anthropomorphic object character',
};

const FRAMING: Record<string, string> = {
  bust: 'head and shoulders bust framing, cut at the chest',
  half: 'half body framing, cut at the waist',
  full: 'full body, head to feet fully visible with space around',
};

const PRESET_STYLE: Record<string, string> = {
  photo: 'realistic photo, soft studio light',
  'flat-illustration': 'flat vector illustration, clean shapes',
  anime: 'anime style, cel shading',
  'cartoon-3d': 'stylized 3D cartoon render',
  clay: 'claymation style, plasticine texture',
  watercolor: 'watercolor illustration',
  comic: 'comic book style, bold ink lines',
  'pixel-art': 'pixel art',
};

const CLEAN_BACKGROUND = (hex: string) =>
  `Single character only, centered, isolated on a perfectly flat uniform solid ${hex} background. ` +
  'No frame, no border, no outline around the figure, no vignette, no floor, no drop shadow, no text, no watermark, no other objects.';

type AvatarLook = Pick<
  Avatar,
  'kind' | 'framing' | 'description' | 'stylePreset' | 'stylePrompt'
>;

const look = (avatar: AvatarLook, brandStyle: string | null): string =>
  [
    KIND_STYLE[avatar.kind] ?? 'character',
    avatar.description.trim(),
    avatar.stylePreset ? PRESET_STYLE[avatar.stylePreset] : null,
    avatar.stylePrompt ? `Style: ${avatar.stylePrompt.trim()}` : null,
    brandStyle ? `Brand style: ${brandStyle}` : null,
    FRAMING[avatar.framing] ?? FRAMING.bust,
  ]
    .filter(Boolean)
    .join('. ');

/** Prompt of one anchor candidate (from text, no reference). */
export const candidatePrompt = (
  avatar: AvatarLook,
  anchorSlot: string,
  brandStyle: string | null = null,
): string =>
  [
    look(avatar, brandStyle),
    shotSpec(anchorSlot)?.direction ?? 'front view',
    CLEAN_BACKGROUND(backdropFor(avatar.description)),
  ].join('. ');

/** Prompt of one set shot, edited from the anchor reference. */
export const shotPrompt = (
  avatar: AvatarLook,
  slot: string,
  options: {
    customDirection?: string | null;
    note?: string | null;
    brandStyle?: string | null;
  } = {},
): string =>
  [
    'Same character as the reference image: keep identical face, hair, colours, outfit, proportions and art style',
    look(avatar, options.brandStyle ?? null),
    options.customDirection?.trim() || shotSpec(slot)?.direction || slot,
    options.note ? `Correction: ${options.note}` : null,
    'same scale and camera distance as the reference',
    CLEAN_BACKGROUND(backdropFor(avatar.description)),
  ]
    .filter(Boolean)
    .join('. ');
