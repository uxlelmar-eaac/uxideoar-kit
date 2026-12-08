'use client';

import { useState } from 'react';
import { HiOutlinePhoto, HiPlus } from 'react-icons/hi2';
import { Button, StatusPage } from '@/common/ui';
import type { SceneImagesGenerator } from '@/modules/studio/components/scenes/SceneImagePanel';
import SceneInspector, { type InspectorTab } from '@/modules/studio/components/scenes/SceneInspector';
import SceneList from '@/modules/studio/components/scenes/SceneList';
import type { SceneActions } from '@/modules/studio/hooks/useScenesState';
import type { SceneAsset } from '@/modules/studio/lib/sceneAssets';
import type { StudioScene } from '@/modules/studio/lib/studioScene';
import type { VisualStyleChoice } from '@/modules/studio/lib/visualStyles';
import styles from '@/modules/studio/styles/ScenesWorkspace.module.css';

const COPY = {
  emptyTitle: 'Este guion gráfico no tiene escenas',
  emptyDescription: 'Trae el texto del guion desde la base o empieza con una escena en blanco.',
  add: 'Añadir escena',
};

export interface StoryboardScenesViewProps {
  scenes: StudioScene[];
  actions: SceneActions;
  /** Seconds each scene lasts in the render, by scene id. */
  secondsById: ReadonlyMap<string, number>;
  assets: readonly SceneAsset[];
  frame: { width: number; height: number };
  visualStyleId: VisualStyleChoice;
  generateImages: SceneImagesGenerator;
  selectedId: string | null;
  onSelect: (id: string) => void;
  disabled: boolean;
}

/** The scene list beside the inspector of the selected scene: text, image and motion. */
export function StoryboardScenesView({
  scenes,
  actions,
  secondsById,
  assets,
  frame,
  visualStyleId,
  generateImages,
  selectedId,
  onSelect,
  disabled,
}: StoryboardScenesViewProps) {
  const [tab, setTab] = useState<InspectorTab>('text');
  if (scenes.length === 0) {
    return (
      <StatusPage compact icon={<HiOutlinePhoto />} title={COPY.emptyTitle} description={COPY.emptyDescription}>
        <Button iconStart={<HiPlus />} disabled={disabled} onClick={() => actions.add()}>
          {COPY.add}
        </Button>
      </StatusPage>
    );
  }
  const selectedIndex = Math.max(0, scenes.findIndex((scene) => scene.id === selectedId));
  const selected = scenes[selectedIndex];
  return (
    <div className={styles.split}>
      <SceneList
        actions={actions}
        assets={assets}
        disabled={disabled}
        onSelect={onSelect}
        scenes={scenes}
        seconds={scenes.map((scene) => secondsById.get(scene.id) ?? 0)}
        selectedId={selected.id}
      />
      <SceneInspector
        actions={actions}
        assets={assets}
        disabled={disabled}
        frame={frame}
        generateImages={generateImages}
        index={selectedIndex}
        key={selected.id}
        onTabChange={setTab}
        scene={selected}
        sceneCount={scenes.length}
        tab={tab}
        visualStyleId={visualStyleId}
      />
    </div>
  );
}
