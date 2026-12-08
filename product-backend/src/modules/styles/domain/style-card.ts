/**
 * Style cards (Sloth-inspired): thematic video style = skill + stages + defaults.
 * Built-ins live in code; user styles merge from the database.
 */

import type { SceneKind } from '../../render/domain/scene-kind';
import type { VisualStyleId } from '../../render/domain/visual-style';

export type StylePhase = 'idea' | 'script' | 'sound' | 'video' | 'delivery';

export const STYLE_PHASES: readonly StylePhase[] = [
  'idea',
  'script',
  'sound',
  'video',
  'delivery',
];

export type StyleLookId = 'plano' | 'barra' | 'fijo' | 'mono' | 'calido';
export type ScriptTone = 'didactico' | 'cercano' | 'directo';

/** One studio step; done when a project artifact with `readyKey` exists. */
export interface StyleStage {
  readonly name: string;
  readonly readyKey: string;
  readonly phase: StylePhase;
  readonly waitHint?: string;
  readonly copyable?: boolean;
}

export type StyleVoice =
  | false
  | { readonly ownLabel: string }
  | undefined;

export interface StyleDefaults {
  readonly preferredFormatId: string;
  readonly defaultTone: ScriptTone;
  readonly defaultLookId: StyleLookId;
  readonly voiceRecommended: boolean;
  readonly templateHint?: string;
  /** Visual style suggested for new videos of this card (`render/domain/visual-style.ts`). */
  readonly defaultVisualStyleId?: VisualStyleId;
  /** Scene kinds the planner may pick for this card (`render/domain/scene-kind.ts`). */
  readonly defaultSceneKinds?: readonly SceneKind[];
}

/** Product card shown in the studio strip. */
export interface StyleCard {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly skill: string;
  readonly icon: string;
  readonly stages?: readonly StyleStage[];
  readonly voice?: StyleVoice;
  readonly batch?: { readonly prefix: string };
  /** True when the card comes from the user's UserStyle rows. */
  readonly owned?: boolean;
  readonly defaults: StyleDefaults;
  /** System prompt fragment for script drafting. */
  readonly scriptSystemExtra: string;
}

export interface StyleSkillDoc {
  readonly id: string;
  readonly markdown: string;
}

export const isStylePhase = (value: unknown): value is StylePhase =>
  typeof value === 'string' &&
  (STYLE_PHASES as readonly string[]).includes(value);

/** Studio video cards have at least one stage with a phase. */
export const isStudioCard = (card: StyleCard): boolean =>
  !!card.stages?.some((stage) => stage.phase);
