'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { HiOutlineArrowPath, HiOutlinePhoto, HiOutlineSparkles } from 'react-icons/hi2';
import { Button } from '@/common/ui';
import { buildProjectStoryboard, type IllustrateMode } from '../../api/studio-projects.api';
import type { SceneSaveStatus } from '../../hooks/useScenesAutosave';
import type { SceneActions } from '../../hooks/useScenesState';
import { scenesCopy as COPY } from '../../i18n/scenes.es';
import { filledScenes, sceneToStored, type StudioScene } from '../../lib/studioScene';
import { visualStyleField, type VisualStyleChoice } from '../../lib/visualStyles';
import LookPicker, { type RenderLookId } from '../LookPicker';
import VisualStylePicker from '../VisualStylePicker';
import styles from '../../styles/ScenesWorkspace.module.css';
import type { SceneKind } from '../../lib/sceneKind';

type SceneToolbarProps = {
  scenes: StudioScene[] | null;
  hasScript: boolean;
  projectId: string | null;
  lookId: RenderLookId;
  onLookChange: (id: RenderLookId) => void;
  visualStyleId: VisualStyleChoice;
  /** The style card's `defaultSceneKinds`, for the scene planner. */
  sceneKinds?: readonly SceneKind[];
  onVisualStyleChange: (id: VisualStyleChoice) => void;
  photoIds: readonly number[];
  actions: SceneActions;
  onSplitScenes: () => void;
  onMergeScenes: () => void;
  saveStatus: SceneSaveStatus;
  disabled?: boolean;
};

/** Escenas toolbar: global look and style, batch illustration and save state. */
export default function SceneToolbar({
  scenes,
  hasScript,
  projectId,
  lookId,
  onLookChange,
  visualStyleId,
  sceneKinds,
  onVisualStyleChange,
  photoIds,
  actions,
  onSplitScenes,
  onMergeScenes,
  saveStatus,
  disabled = false,
}: SceneToolbarProps) {
  const queryClient = useQueryClient();
  const illustrate = useMutation({
    mutationFn: async (mode: IllustrateMode) => {
      const board = await buildProjectStoryboard(projectId as string, {
        scenes: filledScenes(scenes).map(sceneToStored),
        mode,
        ...visualStyleField(visualStyleId),
        ...(sceneKinds?.length ? { sceneKinds } : {}),
      });
      return { board };
    },
    onSuccess: ({ board }) => {
      actions.applyImages(board.scenes);
      void queryClient.invalidateQueries({ queryKey: ['assets'] });
    },
  });

  const filled = filledScenes(scenes);
  const missing = filled.filter(scene => scene.backgroundId === null).length;
  const canIllustrate = Boolean(projectId) && filled.length > 0 && !disabled && !illustrate.isPending;
  const regenerateAll = () => {
    if (typeof window !== 'undefined' && !window.confirm(COPY.regenerateAllConfirm)) return;
    illustrate.mutate('all');
  };

  return (
    <div aria-label={COPY.toolbar} className={styles.toolbar} role="toolbar">
      <details className={styles.styleBox}>
        <summary>{COPY.globalStyle}</summary>
        <div className={styles.panelStack}>
          <LookPicker lookId={lookId} onChange={onLookChange} />
          <VisualStylePicker
            disabled={disabled}
            lookId={lookId}
            onChange={onVisualStyleChange}
            visualStyleId={visualStyleId}
          />
        </div>
      </details>

      <div className={styles.toolbarRow}>
        <Button
          disabled={disabled || (scenes === null && !hasScript)}
          onClick={scenes === null ? onSplitScenes : onMergeScenes}
          size="sm"
          variant="secondary"
        >
          {scenes === null ? COPY.editByScenes : COPY.backToFullScript}
        </Button>
        {scenes !== null && (
          <>
            <Button
              disabled={!canIllustrate || missing === 0}
              onClick={() => illustrate.mutate('missing')}
              size="sm"
              variant="primary"
            >
              <HiOutlineSparkles aria-hidden />{' '}
              {illustrate.isPending ? COPY.illustrating : `${COPY.illustrateMissing} (${missing})`}
            </Button>
            <Button disabled={!canIllustrate} onClick={regenerateAll} size="sm" variant="secondary">
              <HiOutlineArrowPath aria-hidden /> {COPY.regenerateAll}
            </Button>
            <Button
              disabled={disabled || photoIds.length === 0}
              onClick={() => actions.distributePhotos([...photoIds])}
              size="sm"
              variant="secondary"
            >
              <HiOutlinePhoto aria-hidden /> {COPY.distributePhotos}
            </Button>
          </>
        )}
        <span aria-live="polite" className={styles.saveStatus} data-status={saveStatus}>
          {COPY.save[saveStatus]}
        </span>
      </div>
      {scenes !== null && !projectId && <p className={styles.hint}>{COPY.needsProject}</p>}
      {illustrate.isError && (
        <p className={styles.alert} role="alert">
          {illustrate.error.message}
        </p>
      )}
      {illustrate.data && (
        <p className={styles.hint} role="status">
          {illustrate.data.board.notice
            ? COPY.notices[illustrate.data.board.notice]
            : COPY.illustrated(illustrate.data.board.generatedCount)}
        </p>
      )}
    </div>
  );
}
