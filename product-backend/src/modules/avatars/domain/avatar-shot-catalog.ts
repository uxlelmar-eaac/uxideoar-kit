import {
  DEFAULT_SHOTS,
  EXTRA_SHOTS,
  SHEET_SHOT,
  type ShotSpec,
} from './avatar-shot-specs';

export { DEFAULT_SHOTS, EXTRA_SHOTS, SHEET_SHOT, type ShotSpec };

/** Shots an avatar needs approved before it can talk in stop motion. */
export const READY_SLOTS = [
  'frontal',
  'mouth_A',
  'mouth_B',
  'mouth_C',
  'mouth_D',
  'mouth_E',
  'mouth_F',
] as const;

export const SET_TEMPLATE_IDS = [
  'default',
  'news',
  'influencer',
  'teacher',
  'mascot',
  'custom',
] as const;
export type SetTemplateId = (typeof SET_TEMPLATE_IDS)[number];

const MOUTHS = [
  'mouth_A',
  'mouth_B',
  'mouth_C',
  'mouth_D',
  'mouth_E',
  'mouth_F',
];

/** Which shots each set template proposes; the user can still add or remove any. */
export const SET_TEMPLATES: Readonly<
  Record<SetTemplateId, { label: string; slots: readonly string[] }>
> = {
  default: {
    label: 'Completa (24 tomas)',
    slots: DEFAULT_SHOTS.map(shot => shot.slot),
  },
  news: {
    label: 'Presentador de noticias',
    slots: [
      'frontal',
      'three_quarter_left',
      'three_quarter_right',
      ...MOUTHS,
      'serious',
      'smile',
      'thinking',
      'surprise',
      'pointing',
      'explaining',
    ],
  },
  influencer: {
    label: 'Influencer',
    slots: [
      'frontal',
      'three_quarter_left',
      'three_quarter_right',
      ...MOUTHS,
      'smile',
      'laugh',
      'surprise',
      'wink',
      'waving',
      'pointing',
    ],
  },
  teacher: {
    label: 'Profesor',
    slots: [
      'frontal',
      'three_quarter_left',
      'three_quarter_right',
      ...MOUTHS,
      'smile',
      'thinking',
      'serious',
      'pointing',
      'explaining',
      'arms_crossed',
    ],
  },
  mascot: {
    label: 'Mascota',
    slots: [
      'frontal',
      'three_quarter_left',
      'three_quarter_right',
      'back',
      ...MOUTHS,
      'smile',
      'laugh',
      'surprise',
      'sad',
      'waving',
    ],
  },
  custom: {
    label: 'Personalizada (mínimo para hablar)',
    slots: [...READY_SLOTS],
  },
};

const CATALOG = new Map(
  [...DEFAULT_SHOTS, ...EXTRA_SHOTS, SHEET_SHOT].map(shot => [shot.slot, shot]),
);

export const shotSpec = (slot: string): ShotSpec | null =>
  CATALOG.get(slot) ?? null;

export const isCatalogSlot = (slot: string): boolean => CATALOG.has(slot);

export const allCatalogShots = (): readonly ShotSpec[] => [...CATALOG.values()];

export const parseSetTemplate = (raw: unknown): SetTemplateId =>
  typeof raw === 'string' &&
  (SET_TEMPLATE_IDS as readonly string[]).includes(raw)
    ? (raw as SetTemplateId)
    : 'default';

/** Slots to plan: the template, plus additions, minus removals, never dropping the ready minimum. */
export const planSetSlots = (
  templateId: SetTemplateId,
  add: readonly string[] = [],
  remove: readonly string[] = [],
): string[] => {
  const removed = new Set(
    remove.filter(slot => !(READY_SLOTS as readonly string[]).includes(slot)),
  );
  const slots = [
    ...SET_TEMPLATES[templateId].slots,
    ...READY_SLOTS,
    ...add.filter(isCatalogSlot),
  ];
  return [...new Set(slots)].filter(slot => !removed.has(slot));
};

export const candidateSlot = (index: number): string =>
  `candidate-${index + 1}`;

export const isCandidateSlot = (slot: string): boolean =>
  /^candidate-\d+$/.test(slot);

/** Next free `custom-<n>` slot. */
export const nextCustomSlot = (taken: readonly string[]): string => {
  const numbers = taken
    .map(slot => /^custom-(\d+)$/.exec(slot)?.[1])
    .filter((value): value is string => value !== undefined)
    .map(Number);
  return `custom-${numbers.length === 0 ? 1 : Math.max(...numbers) + 1}`;
};

/** Label of any slot, for views. */
export const slotLabel = (slot: string): string => {
  const spec = shotSpec(slot);
  if (spec) return spec.label;
  if (isCandidateSlot(slot)) return `Candidata ${slot.split('-')[1]}`;
  if (slot.startsWith('custom-')) return `Toma libre ${slot.split('-')[1]}`;
  return slot;
};
