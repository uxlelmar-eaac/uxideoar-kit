'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { generateSceneImages } from '../../api/studio-projects.api';
import { useAudioDuration } from '../../hooks/useAudioDuration';
import { scenesCopy as COPY } from '../../i18n/scenes.es';
import { distributablePhotoIds, sceneBackgroundAssets } from '../../lib/sceneAssets';
import { sceneSecondsFor } from '../../lib/sceneTiming';
import { filledScenes } from '../../lib/studioScene';
import { getVideoFormat } from '../../lib/videoFormats';
import styles from '../../styles/ScenesWorkspace.module.css';
import projectStyles from '../../styles/StudioProject.module.css';
import type { SceneImagesGenerator } from '../scenes/SceneImagePanel';
import SceneInspector, { type InspectorTab } from '../scenes/SceneInspector';
import SceneList from '../scenes/SceneList';
import SceneTimeline from '../scenes/SceneTimeline';
import SceneToolbar from '../scenes/SceneToolbar';
import LinkedStoryboardCard, { useProjectStoryboard } from './LinkedStoryboardCard';
import type { StudioSectionProps } from './studioSectionTypes';

const QUICK_COPY = {
  quick: 'Editor rápido',
  quickLinked:
    'Editor rápido (el guion gráfico del taller reemplaza estas escenas cada vez que se guarda)',
};

const urlOf = (asset: { url?: unknown } | undefined): string | null =>
  asset && typeof asset.url === 'string' ? asset.url : null;

/**
 * Escenas: the workshop storyboard feeding the video and, folded below once
 * there is one, the quick editor: toolbar (global style, batch images, save
 * state), the scene list, the inspector of the selected scene and the timeline.
 */
export default function ScenesSection(props: StudioSectionProps) {
  const { scenes, assets, musicOptions, sceneActions } = props;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('text');
  const backgroundAssets = useMemo(() => sceneBackgroundAssets(assets), [assets]);
  const photoIds = useMemo(() => distributablePhotoIds(backgroundAssets), [backgroundAssets]);
  const frame = getVideoFormat(props.formatId);
  const { projectId } = props;
  const { storyboardId } = useProjectStoryboard(projectId);
  const [open, setOpen] = useState(!storyboardId);
  useEffect(() => setOpen(!storyboardId), [storyboardId]);
  const projectImages = useCallback<SceneImagesGenerator>(
    input => generateSceneImages(projectId as string, input),
    [projectId],
  );

  const narration =
    props.narrationAssetId === null
      ? undefined
      : (musicOptions.find(asset => asset.id === props.narrationAssetId) ??
        assets.find(asset => asset.id === props.narrationAssetId));
  const music =
    props.musicAssetId === null
      ? undefined
      : musicOptions.find(asset => asset.id === props.musicAssetId);
  const narrationUrl = urlOf(narration);
  const narrationSeconds = useAudioDuration(narrationUrl);

  const filled = useMemo(() => filledScenes(scenes), [scenes]);
  const filledSeconds = useMemo(
    () => sceneSecondsFor(filled, narrationSeconds),
    [filled, narrationSeconds],
  );
  const secondsBySceneId = new Map(filled.map((scene, index) => [scene.id, filledSeconds[index]]));

  const selectedIndex = scenes
    ? Math.max(
        0,
        scenes.findIndex(scene => scene.id === selectedId),
      )
    : -1;
  const selected = scenes?.[selectedIndex];

  return (
    <>
      <LinkedStoryboardCard projectId={projectId} />
      <details
        className={projectStyles.quickDraft}
        open={open}
        onToggle={event => setOpen((event.currentTarget as HTMLDetailsElement).open)}
      >
        <summary>{storyboardId ? QUICK_COPY.quickLinked : QUICK_COPY.quick}</summary>
        <div className={`${styles.workspace} ${projectStyles.quickDraftBody}`}>
          <SceneToolbar
            actions={sceneActions}
            disabled={props.isBusy}
            hasScript={props.scriptText.trim().length > 0}
            lookId={props.lookId}
            onLookChange={props.onLookChange}
            onMergeScenes={props.onMergeScenes}
            onSplitScenes={props.onSplitScenes}
            onVisualStyleChange={props.onVisualStyleChange}
            photoIds={photoIds}
            projectId={props.projectId}
            saveStatus={props.sceneSaveStatus}
            scenes={scenes}
            visualStyleId={props.visualStyleId}
            sceneKinds={props.sceneKinds}
          />

          {scenes === null || !selected ? (
            <p className={styles.hint}>{props.scriptText.trim() ? COPY.noScenes : COPY.noScript}</p>
          ) : (
            <>
              <div className={styles.split}>
                <SceneList
                  actions={sceneActions}
                  assets={backgroundAssets}
                  disabled={props.isBusy}
                  onSelect={setSelectedId}
                  scenes={scenes}
                  seconds={scenes.map(scene => secondsBySceneId.get(scene.id) ?? 0)}
                  selectedId={selected.id}
                />
                <SceneInspector
                  actions={sceneActions}
                  assets={backgroundAssets}
                  disabled={props.isBusy}
                  frame={frame}
                  index={selectedIndex}
                  key={selected.id}
                  onTabChange={setInspectorTab}
                  projectId={projectId}
                  generateImages={projectId ? projectImages : null}
                  scene={selected}
                  sceneCount={scenes.length}
                  tab={inspectorTab}
                  visualStyleId={props.visualStyleId}
                />
              </div>
              <SceneTimeline
                assets={backgroundAssets}
                disabled={props.isBusy}
                lookId={props.lookId}
                musicUrl={urlOf(music)}
                narrationUrl={narrationUrl}
                onReferScene={props.onReferScene}
                onSelect={setSelectedId}
                scenes={filled}
                seconds={filledSeconds}
                selectedId={selected.id}
                styleId={props.studioStyle.styleId}
              />
            </>
          )}
        </div>
      </details>
    </>
  );
}
