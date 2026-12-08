'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { HiPlus } from 'react-icons/hi2';
import { Button, Input, Select, Skeleton } from '@/common/ui';
import { RangeField, formatPercent } from '@/modules/audio/components/RangeField';
import { useStudioAssets } from '@/modules/studio/hooks/useStudioLibrary';
import type { BrandKit, BrandKitInput, LogoPosition, VideoDetail, VideoPatch } from '../api/videos.api';
import { useBrandKitActions, useBrandKits } from '../hooks/useVideo';
import { LOGO_POSITION_LABEL, assetContentUrl } from '../lib/videoLabels';
import BrandKitStyleFields from './BrandKitStyleFields';
import styles from '../styles/VideoWorkspace.module.css';

const NONE = '';

const COPY = {
  use: 'Marca de este video',
  noKit: 'Sin marca',
  useHint: 'El logo va encima de todo el video; la entrada y el cierre se pegan antes y después. Los cortes llevan solo el logo.',
  kits: 'Tus kits de marca',
  newKit: 'Nuevo kit',
  newName: 'Mi marca',
  noKits: 'Crea un kit con tu logo, y si quieres una entrada y un cierre.',
  name: 'Nombre',
  logo: 'Logo',
  noLogo: 'Sin logo',
  position: 'Posición del logo',
  opacity: 'Opacidad',
  scale: 'Tamaño',
  intro: 'Entrada',
  outro: 'Cierre',
  noClip: 'Ninguna',
  clipHint: 'Una imagen se muestra 3 s; un video entra completo.',
  save: 'Guardar kit',
  remove: 'Borrar',
  uses: (count: number) => (count === 1 ? 'Lo usa 1 video' : `Lo usan ${count} videos`),
  saved: 'Kit guardado',
  logoPreview: 'Vista previa del logo',
  default: 'por defecto',
};

const LOGO_SPOT: Record<LogoPosition, CSSProperties> = {
  'top-left': { top: '6%', left: '4%' },
  'top-right': { top: '6%', right: '4%' },
  'bottom-left': { bottom: '6%', left: '4%' },
  'bottom-right': { bottom: '6%', right: '4%' },
};

const kitInput = (kit: BrandKit): BrandKitInput => ({
  name: kit.name,
  logoAssetId: kit.logoAssetId,
  logoPosition: kit.logoPosition,
  logoOpacity: kit.logoOpacity,
  logoScale: kit.logoScale,
  introAssetId: kit.introAssetId,
  outroAssetId: kit.outroAssetId,
  primaryColor: kit.primaryColor,
  accentColor: kit.accentColor,
  fontFamily: kit.fontFamily,
  defaultVoiceId: kit.defaultVoiceId,
  isDefault: kit.isDefault,
});

function KitEditor({
  kit,
  actions: menu,
  onDone,
  onError,
}: {
  kit: BrandKit;
  /** Library menu (folders, duplicate…) shown next to the name on the «Kit de marca» page. */
  actions?: ReactNode;
  onDone: (message: string) => void;
  onError: (error: Error) => void;
}) {
  const actions = useBrandKitActions();
  const assets = useStudioAssets(true);
  const [form, setForm] = useState<BrandKitInput>(() => kitInput(kit));
  useEffect(() => setForm(kitInput(kit)), [kit]);
  const images = (assets.data ?? []).filter((asset) => asset.kind === 'IMAGE');
  const clips = (assets.data ?? []).filter((asset) => asset.kind === 'IMAGE' || asset.kind === 'VIDEO');
  const set = (patch: BrandKitInput) => setForm((current) => ({ ...current, ...patch }));
  const idOf = (value: string) => (value ? Number(value) : null);
  const position = form.logoPosition ?? 'top-right';

  return (
    <li className={styles.card}>
      <div className={styles.cardHead}>
        <strong>{kit.isDefault ? `${kit.name} · ${COPY.default}` : kit.name}</strong>
        <span className={styles.muted}>{COPY.uses(kit.videoCount)}</span>
        {menu}
      </div>
      <div className={styles.fields}>
        <Input label={COPY.name} value={form.name ?? ''} maxLength={60} onChange={(event) => set({ name: event.target.value })} />
        <Select
          id={`kit-logo-${kit.id}`}
          label={COPY.logo}
          value={form.logoAssetId ? String(form.logoAssetId) : NONE}
          onChange={(event) => set({ logoAssetId: idOf(event.target.value) })}
          options={[{ value: NONE, label: COPY.noLogo }, ...images.map((asset) => ({ value: String(asset.id), label: asset.name }))]}
        />
        <Select
          id={`kit-position-${kit.id}`}
          label={COPY.position}
          value={position}
          onChange={(event) => set({ logoPosition: event.target.value as LogoPosition })}
          options={(Object.keys(LOGO_POSITION_LABEL) as LogoPosition[]).map((value) => ({
            value,
            label: LOGO_POSITION_LABEL[value],
          }))}
        />
        <RangeField
          label={COPY.opacity}
          value={form.logoOpacity ?? 0.85}
          min={0.1}
          max={1}
          step={0.05}
          format={formatPercent}
          onChange={(logoOpacity) => set({ logoOpacity })}
        />
        <RangeField
          label={COPY.scale}
          value={form.logoScale ?? 0.14}
          min={0.05}
          max={0.4}
          step={0.01}
          format={formatPercent}
          onChange={(logoScale) => set({ logoScale })}
        />
        <Select
          id={`kit-intro-${kit.id}`}
          label={COPY.intro}
          value={form.introAssetId ? String(form.introAssetId) : NONE}
          onChange={(event) => set({ introAssetId: idOf(event.target.value) })}
          options={[{ value: NONE, label: COPY.noClip }, ...clips.map((asset) => ({ value: String(asset.id), label: asset.name }))]}
        />
        <Select
          id={`kit-outro-${kit.id}`}
          label={COPY.outro}
          value={form.outroAssetId ? String(form.outroAssetId) : NONE}
          onChange={(event) => set({ outroAssetId: idOf(event.target.value) })}
          options={[{ value: NONE, label: COPY.noClip }, ...clips.map((asset) => ({ value: String(asset.id), label: asset.name }))]}
        />
      </div>
      <p className={styles.muted}>{COPY.clipHint}</p>
      <BrandKitStyleFields kitId={kit.id} form={form} set={set} />
      {form.logoAssetId && (
        <div className={styles.coverPreview} aria-label={COPY.logoPreview} role="img">
          <img
            alt=""
            src={assetContentUrl(form.logoAssetId)}
            style={{
              position: 'absolute',
              width: `${(form.logoScale ?? 0.14) * 100}%`,
              height: 'auto',
              opacity: form.logoOpacity ?? 0.85,
              ...LOGO_SPOT[position],
            }}
          />
        </div>
      )}
      <div className={styles.row}>
        <Button
          size="sm"
          loading={actions.update.isPending}
          onClick={() =>
            actions.update.mutate({ id: kit.id, input: form }, { onSuccess: () => onDone(COPY.saved), onError })
          }
        >
          {COPY.save}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          loading={actions.remove.isPending}
          onClick={() => actions.remove.mutate(kit.id, { onError })}
        >
          {COPY.remove}
        </Button>
      </div>
    </li>
  );
}

/** The kit applied to this video, and the kits themselves: logo, position, intro and outro. */
export function VideoBrandView({
  video,
  onSource,
  onDone,
  onError,
  disabled,
}: {
  video: VideoDetail;
  onSource: (patch: VideoPatch) => void;
  onDone: (message: string) => void;
  onError: (error: Error) => void;
  disabled: boolean;
}) {
  const kits = useBrandKits();
  const list = kits.data ?? [];
  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-labelledby="video-brand-use">
        <h2 id="video-brand-use" className={styles.sectionTitle}>
          {COPY.use}
        </h2>
        <Select
          id="video-brand-kit"
          label={COPY.use}
          hideLabel
          value={video.brandKit?.id ?? NONE}
          disabled={disabled}
          onChange={(event) => onSource({ brandKitId: event.target.value || null })}
          options={[{ value: NONE, label: COPY.noKit }, ...list.map((kit) => ({ value: kit.id, label: kit.name }))]}
        />
        <p className={styles.muted}>{COPY.useHint}</p>
      </section>

      <BrandKitList onDone={onDone} onError={onError} />
    </div>
  );
}

/** The user's kits, each with its editor; also the «Kit de marca» page. */
export function BrandKitList({
  onDone,
  onError,
  toolbar,
  visible,
  actionsFor,
}: {
  onDone: (message: string) => void;
  onError: (error: Error) => void;
  /** Extra controls under the heading, such as the folder bar. */
  toolbar?: ReactNode;
  /** Narrows the kits shown (for example to one folder). */
  visible?: (kits: BrandKit[]) => BrandKit[];
  actionsFor?: (kit: BrandKit) => ReactNode;
}) {
  const kits = useBrandKits();
  const actions = useBrandKitActions();
  const all = kits.data ?? [];
  const list = visible ? visible(all) : all;
  return (
    <section className={styles.stack} aria-labelledby="video-brand-kits">
      <div className={styles.cardHead}>
        <h2 id="video-brand-kits" className={styles.sectionTitle}>
          {COPY.kits}
        </h2>
        <Button
          size="sm"
          variant="secondary"
          iconStart={<HiPlus />}
          loading={actions.create.isPending}
          onClick={() => actions.create.mutate({ name: COPY.newName }, { onError })}
        >
          {COPY.newKit}
        </Button>
      </div>
      {kits.isLoading && <Skeleton variant="block" height="8rem" />}
      {toolbar}
      {kits.isSuccess && all.length === 0 && <p className={styles.hint}>{COPY.noKits}</p>}
      <ul className={styles.cuts}>
        {list.map((kit) => (
          <KitEditor key={kit.id} kit={kit} actions={actionsFor?.(kit)} onDone={onDone} onError={onError} />
        ))}
      </ul>
    </section>
  );
}
