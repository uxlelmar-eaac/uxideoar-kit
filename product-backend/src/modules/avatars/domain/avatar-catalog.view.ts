import {
  DEFAULT_SHOTS,
  EXTRA_SHOTS,
  READY_SLOTS,
  SET_TEMPLATES,
  SET_TEMPLATE_IDS,
} from './avatar-shot-catalog';
import {
  AVATAR_FRAMINGS,
  AVATAR_KINDS,
  AVATAR_STYLE_PRESETS,
} from './avatar.rules';

const KIND_LABELS: Record<(typeof AVATAR_KINDS)[number], string> = {
  realistic: 'Realista',
  illustrated: 'Ilustrado',
  '3d': '3D',
  mascot: 'Mascota',
  object: 'Objeto',
};

const FRAMING_LABELS: Record<(typeof AVATAR_FRAMINGS)[number], string> = {
  bust: 'Busto',
  half: 'Medio cuerpo',
  full: 'Cuerpo entero',
};

const PRESET_LABELS: Record<(typeof AVATAR_STYLE_PRESETS)[number], string> = {
  photo: 'Foto realista',
  'flat-illustration': 'Ilustración plana',
  anime: 'Anime',
  'cartoon-3d': 'Caricatura 3D',
  clay: 'Plastilina',
  watercolor: 'Acuarela',
  comic: 'Cómic',
  'pixel-art': 'Pixel art',
};

/** Everything the creation form and the set editor list. */
export const avatarCatalog = () => ({
  kinds: AVATAR_KINDS.map(id => ({ id, label: KIND_LABELS[id] })),
  framings: AVATAR_FRAMINGS.map(id => ({ id, label: FRAMING_LABELS[id] })),
  stylePresets: AVATAR_STYLE_PRESETS.map(id => ({
    id,
    label: PRESET_LABELS[id],
  })),
  templates: SET_TEMPLATE_IDS.map(id => ({
    id,
    label: SET_TEMPLATES[id].label,
    slots: SET_TEMPLATES[id].slots,
  })),
  shots: [...DEFAULT_SHOTS, ...EXTRA_SHOTS].map(({ slot, group, label }) => ({
    slot,
    group,
    label,
    extra: EXTRA_SHOTS.some(extra => extra.slot === slot),
  })),
  readySlots: READY_SLOTS,
  anchorSlots: [
    'frontal',
    'three_quarter_left',
    'three_quarter_right',
    'smile',
  ],
});
