'use client';

import { useRef, useState } from 'react';
import { HiOutlineScissors } from 'react-icons/hi2';
import { Button, Input, Select, Tabs, Textarea } from '@/common/ui';
import type { SceneActions } from '../../hooks/useScenesState';
import { scenesCopy as COPY } from '../../i18n/scenes.es';
import type { SceneAsset } from '../../lib/sceneAssets';
import {
  MAX_SCENE_ACTION_LENGTH,
  MAX_SCENE_LENGTH,
  MAX_SCENE_SECONDS,
  MAX_SCENES,
  MIN_SCENE_SECONDS,
  SCENE_MOTIONS,
  SCENE_TEXT_POSITIONS,
  SCENE_TRANSITIONS,
  type SceneMotion,
  type SceneTextPosition,
  type SceneTransition,
  type StudioScene,
} from '../../lib/studioScene';
import type { VisualStyleChoice } from '../../lib/visualStyles';
import styles from '../../styles/ScenesWorkspace.module.css';
import SceneImagePanel, { type SceneImagesGenerator } from './SceneImagePanel';
import SceneKindPanel from './SceneKindPanel';
import SceneFineTune from '@/modules/creative/components/SceneFineTune';
import { sceneKindsCopy } from '../../i18n/sceneKinds.es';

type SceneInspectorProps = {
  scene: StudioScene;
  index: number;
  sceneCount: number;
  generateImages: SceneImagesGenerator | null;
  assets: readonly SceneAsset[];
  visualStyleId: VisualStyleChoice;
  actions: SceneActions;
  frame: { width: number; height: number };
  disabled?: boolean;
  /** Kept by the parent so switching scenes stays on the same tab. */
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  /** Studio project, for the AI rewrite of this scene alone. */
  projectId?: string | null;
};

export type InspectorTab = 'text' | 'image' | 'motion' | 'kind';

const durationOf = (value: string): number | undefined => {
  if (value === '') return undefined;
  const seconds = Math.round(Number(value));
  if (!Number.isFinite(seconds)) return undefined;
  return Math.min(MAX_SCENE_SECONDS, Math.max(MIN_SCENE_SECONDS, seconds));
};

/** Settings of the selected scene, one tab per concern. */
export default function SceneInspector({
  scene,
  index,
  sceneCount,
  generateImages,
  assets,
  visualStyleId,
  actions,
  frame,
  disabled = false,
  tab,
  onTabChange,
  projectId = null,
}: SceneInspectorProps) {
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const splitAt = cursor ?? -1;
  const canSplit =
    !disabled &&
    sceneCount < MAX_SCENES &&
    splitAt > 0 &&
    scene.text.slice(0, splitAt).trim().length > 0 &&
    scene.text.slice(splitAt).trim().length > 0;
  const trackCursor = () => setCursor(textRef.current?.selectionStart ?? null);

  const textTab = (
    <div className={styles.panelStack}>
      <Textarea
        disabled={disabled}
        hint={COPY.chars(scene.text.length, MAX_SCENE_LENGTH)}
        label={COPY.text}
        maxLength={MAX_SCENE_LENGTH}
        onChange={event => {
          actions.update(scene.id, { text: event.target.value });
          setCursor(event.target.selectionStart);
        }}
        onClick={trackCursor}
        onKeyUp={trackCursor}
        onSelect={trackCursor}
        ref={textRef}
        rows={5}
        value={scene.text}
      />
      <div className={styles.row}>
        <Button
          disabled={!canSplit}
          onClick={() => {
            actions.split(scene.id, splitAt);
            setCursor(null);
          }}
          size="sm"
          variant="secondary"
        >
          <HiOutlineScissors aria-hidden /> {COPY.splitHere}
        </Button>
        <span className={styles.hint}>{COPY.splitHint}</span>
      </div>
      <SceneFineTune
        disabled={disabled}
        index={index}
        onPause={voicePauseMs => actions.update(scene.id, { voicePauseMs })}
        onText={text => actions.update(scene.id, { text })}
        projectId={projectId}
        voicePauseMs={scene.voicePauseMs}
      />
    </div>
  );

  const motionTab = (
    <div className={styles.panelStack}>
      <Input
        disabled={disabled}
        hint={COPY.durationHint}
        inputMode="numeric"
        label={COPY.duration}
        max={MAX_SCENE_SECONDS}
        min={MIN_SCENE_SECONDS}
        onChange={event => actions.update(scene.id, { durationSeconds: durationOf(event.target.value) })}
        type="number"
        value={scene.durationSeconds ?? ''}
      />
      <Select
        disabled={disabled}
        label={COPY.motion}
        onChange={event => {
          const motion = event.target.value as SceneMotion;
          actions.update(scene.id, { motion: motion === 'auto' ? undefined : motion });
        }}
        options={SCENE_MOTIONS.map(value => ({ value, label: COPY.motions[value] }))}
        value={scene.motion ?? 'auto'}
      />
      <Textarea
        disabled={disabled}
        hint={COPY.actionHint}
        label={COPY.action}
        maxLength={MAX_SCENE_ACTION_LENGTH}
        onChange={event => actions.update(scene.id, { action: event.target.value || undefined })}
        rows={2}
        value={scene.action ?? ''}
      />
      <Select
        disabled={disabled}
        label={COPY.transition}
        onChange={event => {
          const transition = event.target.value as SceneTransition;
          actions.update(scene.id, { transition: transition === 'fade' ? undefined : transition });
        }}
        options={SCENE_TRANSITIONS.map(value => ({ value, label: COPY.transitions[value] }))}
        value={scene.transition ?? 'fade'}
      />
      <Select
        disabled={disabled}
        label={COPY.textPosition}
        onChange={event =>
          actions.update(scene.id, {
            textPosition: (event.target.value || undefined) as SceneTextPosition | undefined,
          })
        }
        options={SCENE_TEXT_POSITIONS.map(value => ({ value, label: COPY.textPositions[value] }))}
        placeholder={COPY.defaultOption}
        value={scene.textPosition ?? ''}
      />
    </div>
  );

  return (
    <section aria-label={COPY.inspector(index)} className={styles.inspector}>
      <p className={styles.panelTitle}>{COPY.inspector(index)}</p>
      <Tabs
        items={[
          { id: 'text', label: COPY.tabText, content: textTab },
          {
            id: 'image',
            label: COPY.tabImage,
            content: (
              <SceneImagePanel
                actions={actions}
                assets={assets}
                disabled={disabled}
                frame={frame}
                generateImages={generateImages}
                scene={scene}
                visualStyleId={visualStyleId}
              />
            ),
          },
          { id: 'motion', label: COPY.tabMotion, content: motionTab },
          {
            id: 'kind',
            label: sceneKindsCopy.tab,
            content: (
              <SceneKindPanel disabled={disabled} onChange={patch => actions.update(scene.id, patch)} scene={scene} />
            ),
          },
        ]}
        label={COPY.tabs}
        onChange={id => onTabChange(id as InspectorTab)}
        value={tab}
      />
    </section>
  );
}
