'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { HiOutlineArrowUpTray, HiOutlineFilm, HiOutlineSparkles } from 'react-icons/hi2';
import { Button, SegmentedControl, Select, Textarea } from '@/common/ui';
import { useUploadAssetMutation } from '@/modules/assets/hooks/useAssets';
import type { SceneImagesResult } from '../../api/studio-projects.api';
import type { SceneActions } from '../../hooks/useScenesState';
import { scenesCopy as COPY } from '../../i18n/scenes.es';
import { findAsset, stillUrlOf, type SceneAsset } from '../../lib/sceneAssets';
import { isClipAsset } from '../../lib/sceneCards';
import { MAX_SCENE_LENGTH, type StudioScene } from '../../lib/studioScene';
import { visualStyleField, type VisualStyleChoice, type VisualStyleId } from '../../lib/visualStyles';
import styles from '../../styles/ScenesWorkspace.module.css';
import SceneMaker from '../sections/SceneMaker';

const UPLOAD_ACCEPT = 'image/png,image/jpeg,image/webp,video/mp4,video/webm';
const VARIANT_COUNTS = ['1', '2', '4'] as const;
type VariantCount = (typeof VARIANT_COUNTS)[number];

/** Paints variants for one scene: the project's or the storyboard's endpoint. */
export type SceneImagesGenerator = (input: {
  text: string;
  imagePrompt?: string;
  visualStyleId?: VisualStyleId;
  count?: number;
}) => Promise<SceneImagesResult>;

type SceneImagePanelProps = {
  scene: StudioScene;
  /** `null` while there is nowhere to generate for (no project yet). */
  generateImages: SceneImagesGenerator | null;
  /** Library photos and clips. */
  assets: readonly SceneAsset[];
  visualStyleId: VisualStyleChoice;
  actions: SceneActions;
  frame: { width: number; height: number };
  disabled?: boolean;
};

/**
 * Imagen of one scene: what the picture shows, variants to choose from, the
 * scene's own history, the library, an upload and the card maker.
 */
export default function SceneImagePanel({
  scene,
  generateImages,
  assets,
  visualStyleId,
  actions,
  frame,
  disabled = false,
}: SceneImagePanelProps) {
  const queryClient = useQueryClient();
  const upload = useUploadAssetMutation();
  const [count, setCount] = useState<VariantCount>('1');
  const generate = useMutation({
    mutationFn: async (target: StudioScene) => {
      const result = await (generateImages as SceneImagesGenerator)({
        text: target.text.trim(),
        ...(target.imagePrompt?.trim() ? { imagePrompt: target.imagePrompt.trim() } : {}),
        ...visualStyleField(visualStyleId),
        count: Number(count),
      });
      return { result, sceneId: target.id };
    },
    onSuccess: ({ result, sceneId }) => {
      actions.addVariants(
        sceneId,
        result.assets.map(asset => asset.id),
      );
      void queryClient.invalidateQueries({ queryKey: ['assets'] });
    },
  });
  const failedCount = generate.data?.result.failedCount ?? 0;

  const subject = scene.imagePrompt?.trim() || scene.text.trim();
  const canGenerate = Boolean(generateImages) && subject.length >= 3 && !disabled && !generate.isPending;
  const history = [...scene.history].reverse();

  const onUpload = async (file: File | undefined) => {
    if (!file) return;
    const sceneId = scene.id;
    try {
      const asset = await upload.mutateAsync(file);
      actions.setBackground(sceneId, asset.id);
    } catch {
      /* upload.error carries the message shown below */
    }
  };

  return (
    <div className={styles.panelStack}>
      <Textarea
        disabled={disabled}
        hint={COPY.promptHint}
        label={COPY.prompt}
        maxLength={MAX_SCENE_LENGTH}
        onChange={event => actions.update(scene.id, { imagePrompt: event.target.value || undefined })}
        placeholder={scene.text.trim()}
        rows={3}
        value={scene.imagePrompt ?? ''}
      />
      <div className={styles.row}>
        <Button
          disabled={disabled || !scene.text.trim()}
          onClick={() => actions.update(scene.id, { imagePrompt: scene.text.trim() })}
          size="sm"
          variant="ghost"
        >
          {COPY.usePromptFromText}
        </Button>
      </div>

      <div className={styles.row}>
        <SegmentedControl
          disabled={disabled}
          label={COPY.variants}
          onChange={setCount}
          options={VARIANT_COUNTS.map(value => ({ value, label: value }))}
          size="sm"
          value={count}
        />
        <Button disabled={!canGenerate} onClick={() => generate.mutate(scene)} variant="primary">
          <HiOutlineSparkles aria-hidden />{' '}
          {generate.isPending ? COPY.generating : COPY.generate(Number(count))}
        </Button>
      </div>
      {!generateImages && <p className={styles.hint}>{COPY.needsProject}</p>}
      {generate.isError && (
        <p className={styles.alert} role="alert">
          {generate.error.message}
        </p>
      )}
      {failedCount > 0 && (
        <p className={styles.hint} role="status">
          {COPY.someFailed(failedCount)}
        </p>
      )}

      {history.length > 0 && (
        <section aria-label={COPY.history}>
          <p className={styles.panelTitle}>{COPY.history}</p>
          <ul className={styles.variantGrid}>
            {history.map((assetId, position) => {
              const asset = findAsset(assets, assetId);
              const url = stillUrlOf(assets, assetId);
              const current = scene.backgroundId === assetId;
              return (
                <li key={assetId}>
                  <Button
                    aria-label={COPY.historyPick(position)}
                    aria-pressed={current}
                    className={`${styles.variant}${current ? ` ${styles.variantCurrent}` : ''}`}
                    disabled={disabled}
                    onClick={() => actions.setBackground(scene.id, assetId)}
                    style={url ? { backgroundImage: `url(${url})` } : undefined}
                    variant="ghost"
                  >
                    {asset && isClipAsset(asset) && <HiOutlineFilm aria-hidden />}
                    {current && <span className={styles.variantBadge}>{COPY.current}</span>}
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Select
        disabled={disabled}
        label={COPY.library}
        onChange={event =>
          actions.setBackground(scene.id, event.target.value === '' ? null : Number(event.target.value))
        }
        options={assets.map(asset => ({
          value: String(asset.id),
          label: isClipAsset(asset) ? `${COPY.clip} · ${asset.name}` : asset.name,
        }))}
        placeholder={COPY.styleBackground}
        value={scene.backgroundId?.toString() ?? ''}
      />

      <div className={styles.row}>
        <label className={styles.upload} data-disabled={disabled || upload.isPending ? 'true' : undefined}>
          <HiOutlineArrowUpTray aria-hidden />
          {upload.isPending ? COPY.uploading : COPY.upload}
          <input
            accept={UPLOAD_ACCEPT}
            disabled={disabled || upload.isPending}
            onChange={event => {
              void onUpload(event.target.files?.[0]);
              event.target.value = '';
            }}
            type="file"
          />
        </label>
        <Button
          disabled={disabled || scene.backgroundId === null}
          onClick={() => actions.setBackground(scene.id, null)}
          size="sm"
          variant="ghost"
        >
          {COPY.removeBackground}
        </Button>
      </div>
      <p className={styles.hint}>{COPY.uploadHint}</p>
      {upload.isError && (
        <p className={styles.alert} role="alert">
          {upload.error.message}
        </p>
      )}

      <details className={styles.makerBox}>
        <summary>{COPY.makeCard}</summary>
        <SceneMaker
          disabled={disabled}
          height={frame.height}
          initialText={scene.text}
          key={scene.id}
          onCreated={assetId => actions.setBackground(scene.id, assetId)}
          width={frame.width}
        />
      </details>
    </div>
  );
}
