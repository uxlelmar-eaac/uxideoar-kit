import type { ShotGroup } from './avatar.rules';

/** One plannable shot: its slot key, group, Spanish label and the English direction for the image model. */
export interface ShotSpec {
  readonly slot: string;
  readonly group: Exclude<ShotGroup, 'candidate' | 'custom'>;
  readonly label: string;
  readonly direction: string;
}

const MOUTH_BASE =
  'front view, neutral face, same head position as the anchor, only the mouth changes:';

/** The default 24 shots (6 angles, 6 mouths, 8 expressions, 4 poses). */
export const DEFAULT_SHOTS: readonly ShotSpec[] = [
  {
    slot: 'frontal',
    group: 'angle',
    label: 'Frontal',
    direction:
      'front view, facing the camera, neutral expression, mouth closed',
  },
  {
    slot: 'three_quarter_left',
    group: 'angle',
    label: '3/4 izquierda',
    direction: 'three-quarter view turned to the left, neutral expression',
  },
  {
    slot: 'three_quarter_right',
    group: 'angle',
    label: '3/4 derecha',
    direction: 'three-quarter view turned to the right, neutral expression',
  },
  {
    slot: 'profile_left',
    group: 'angle',
    label: 'Perfil izquierdo',
    direction: 'left profile view, neutral expression',
  },
  {
    slot: 'profile_right',
    group: 'angle',
    label: 'Perfil derecho',
    direction: 'right profile view, neutral expression',
  },
  {
    slot: 'back',
    group: 'angle',
    label: 'Espalda',
    direction: 'seen from behind, back view',
  },
  {
    slot: 'mouth_A',
    group: 'mouth',
    label: 'Boca A (m, b, p)',
    direction: `${MOUTH_BASE} lips pressed together, closed mouth (m, b, p)`,
  },
  {
    slot: 'mouth_B',
    group: 'mouth',
    label: 'Boca B (s, t, k)',
    direction: `${MOUTH_BASE} slightly open mouth with teeth visible (s, t, k)`,
  },
  {
    slot: 'mouth_C',
    group: 'mouth',
    label: 'Boca C (e, a)',
    direction: `${MOUTH_BASE} open mouth (eh, ae)`,
  },
  {
    slot: 'mouth_D',
    group: 'mouth',
    label: 'Boca D (a abierta)',
    direction: `${MOUTH_BASE} wide open mouth (aa)`,
  },
  {
    slot: 'mouth_E',
    group: 'mouth',
    label: 'Boca E (o)',
    direction: `${MOUTH_BASE} slightly rounded open mouth (ao, er)`,
  },
  {
    slot: 'mouth_F',
    group: 'mouth',
    label: 'Boca F (u, w)',
    direction: `${MOUTH_BASE} puckered lips (uw, oo, w)`,
  },
  {
    slot: 'smile',
    group: 'expression',
    label: 'Sonrisa',
    direction: 'front view, warm smile',
  },
  {
    slot: 'laugh',
    group: 'expression',
    label: 'Risa',
    direction: 'front view, laughing',
  },
  {
    slot: 'surprise',
    group: 'expression',
    label: 'Sorpresa',
    direction: 'front view, surprised, eyebrows raised',
  },
  {
    slot: 'serious',
    group: 'expression',
    label: 'Serio',
    direction: 'front view, serious expression',
  },
  {
    slot: 'thinking',
    group: 'expression',
    label: 'Pensativo',
    direction: 'front view, thoughtful, looking slightly up',
  },
  {
    slot: 'angry',
    group: 'expression',
    label: 'Enojo',
    direction: 'front view, angry frown',
  },
  {
    slot: 'sad',
    group: 'expression',
    label: 'Tristeza',
    direction: 'front view, sad expression',
  },
  {
    slot: 'wink',
    group: 'expression',
    label: 'Guiño',
    direction: 'front view, winking one eye, friendly',
  },
  {
    slot: 'waving',
    group: 'pose',
    label: 'Saludando',
    direction: 'front view, waving one hand hello',
  },
  {
    slot: 'pointing',
    group: 'pose',
    label: 'Señalando',
    direction: 'front view, pointing to the side with one hand',
  },
  {
    slot: 'arms_crossed',
    group: 'pose',
    label: 'Brazos cruzados',
    direction: 'front view, arms crossed, confident',
  },
  {
    slot: 'explaining',
    group: 'pose',
    label: 'Manos explicando',
    direction: 'front view, both hands open explaining something',
  },
];

/** Optional shots for smoother stop motion (plan: blink pairs and 3/4 mouths). */
export const EXTRA_SHOTS: readonly ShotSpec[] = [
  {
    slot: 'blink_half',
    group: 'expression',
    label: 'Parpadeo a medias',
    direction: 'front view, neutral, eyes half closed mid-blink, mouth closed',
  },
  {
    slot: 'blink_closed',
    group: 'expression',
    label: 'Ojos cerrados',
    direction: 'front view, neutral, eyes closed, mouth closed',
  },
  {
    slot: 'three_quarter_left_mouth_open',
    group: 'mouth',
    label: '3/4 izq. boca abierta',
    direction: 'three-quarter view turned to the left, open mouth talking',
  },
  {
    slot: 'three_quarter_right_mouth_open',
    group: 'mouth',
    label: '3/4 der. boca abierta',
    direction: 'three-quarter view turned to the right, open mouth talking',
  },
];

export const SHEET_SHOT: ShotSpec = {
  slot: 'sheet',
  group: 'angle',
  label: 'Hoja de personaje',
  direction:
    'character turnaround sheet: front, three-quarter, profile and back views side by side, same scale, evenly spaced',
};
