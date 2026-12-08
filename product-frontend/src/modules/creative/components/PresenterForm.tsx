'use client';

import { useState } from 'react';
import { Button, Checkbox, Input, Select } from '@/common/ui';
import { NARRATION_VOICES } from '@/modules/studio/components/VoicePicker';
import { useNarrationVoices } from '@/modules/voices/hooks/useNarrationVoices';
import { useProviderVoices } from '@/modules/studio/hooks/useAudioGeneration';
import { useStudioAssets } from '@/modules/studio/hooks/useStudioLibrary';
import { assetContentUrl } from '@/modules/video/lib/videoLabels';
import { usePreviewAudio } from '@/modules/voices/hooks/usePreviewAudio';
import PresenterAvatarPicker from './PresenterAvatarPicker';
import PresenterPortraitMaker from './PresenterPortraitMaker';
import type { Presenter, PresenterInput, PresenterVoiceProvider } from '../api/creative.api';
import styles from '../styles/Creative.module.css';

const NONE = '';

const COPY = {
  name: 'Nombre',
  provider: 'Voz',
  edge: 'Catálogo o mi biblioteca',
  cloned: 'Mi voz clonada (ElevenLabs)',
  voice: 'Cuál',
  noCloned: 'Conecta ElevenLabs en IA y clona tu voz en Voz y música para usarla aquí.',
  portrait: 'Retrato',
  noPortrait: 'Sin retrato',
  portraitHint: 'Una foto de frente, bien iluminada. Abre y cierra el video.',
  makePortrait: 'Generar un retrato nuevo',
  hideMaker: 'Ocultar',
  listen: 'Escuchar la voz',
  sample: 'Hola, soy tu presentador. Así sueno en tus videos.',
  consent:
    'Confirmo que la voz clonada es mía o que tengo permiso escrito de la persona para usarla en mis videos.',
  consentGiven: (date: string) => `Consentimiento registrado el ${date}.`,
  save: 'Guardar presentador',
  create: 'Crear presentador',
};

const formOf = (presenter: Presenter | null): PresenterInput => ({
  name: presenter?.name ?? '',
  voiceProvider: presenter?.voiceProvider ?? 'edge',
  voiceId: presenter?.voiceId ?? NARRATION_VOICES[0].id,
  portraitAssetId: presenter?.portraitAssetId ?? null,
});

/** One presenter: name, a catalog or cloned voice (with consent) and a portrait. */
export default function PresenterForm({
  presenter,
  busy,
  onSave,
}: {
  presenter: Presenter | null;
  busy: boolean;
  onSave: (input: PresenterInput) => void;
}) {
  const [form, setForm] = useState<PresenterInput>(() => formOf(presenter));
  const [consent, setConsent] = useState(false);
  const [making, setMaking] = useState(false);
  const preview = usePreviewAudio();
  const assets = useStudioAssets(true);
  const cloned = useProviderVoices();
  const voices = useNarrationVoices(form.voiceProvider === 'edge' ? form.voiceId : null);
  const images = (assets.data ?? []).filter((asset) => asset.kind === 'IMAGE');
  const set = (patch: PresenterInput) => setForm((current) => ({ ...current, ...patch }));
  const isCloned = form.voiceProvider === 'elevenlabs';
  const clonedVoices = Array.isArray(cloned.data) ? cloned.data : [];
  const needsConsent = isCloned && !presenter?.consentAt;
  const id = presenter?.id ?? 'new';
  const canSave = Boolean(form.name?.trim()) && Boolean(form.voiceId) && (!needsConsent || consent) && !busy;

  const switchProvider = (provider: PresenterVoiceProvider) =>
    set({ voiceProvider: provider, voiceId: provider === 'edge' ? NARRATION_VOICES[0].id : (clonedVoices[0]?.id ?? '') });

  return (
    <div className={styles.fields}>
      <Input label={COPY.name} maxLength={80} value={form.name ?? ''} onChange={(event) => set({ name: event.target.value })} />
      <Select
        id={`presenter-provider-${id}`}
        label={COPY.provider}
        value={form.voiceProvider ?? 'edge'}
        onChange={(event) => switchProvider(event.target.value as PresenterVoiceProvider)}
        options={[
          { value: 'edge', label: COPY.edge },
          { value: 'elevenlabs', label: COPY.cloned },
        ]}
      />
      {isCloned && clonedVoices.length === 0 ? (
        <p className={styles.muted}>{COPY.noCloned}</p>
      ) : (
        <Select
          id={`presenter-voice-${id}`}
          label={COPY.voice}
          value={form.voiceId ?? NONE}
          onChange={(event) => set({ voiceId: event.target.value })}
          options={
            isCloned
              ? clonedVoices.map((voice) => ({ value: voice.id, label: voice.name }))
              : voices.options
          }
        />
      )}
      {!isCloned && form.voiceId && (
        <div className={styles.row}>
          <Button
            size="sm"
            variant="ghost"
            loading={preview.isPending(id)}
            onClick={() => void preview.play(id, { voiceId: form.voiceId!, text: COPY.sample })}
          >
            {COPY.listen}
          </Button>
          {preview.urlFor(id) && <audio controls autoPlay src={preview.urlFor(id)!} />}
          {preview.errorFor(id) && <span className={styles.muted}>{preview.errorFor(id)}</span>}
        </div>
      )}
      <Select
        id={`presenter-portrait-${id}`}
        label={COPY.portrait}
        value={form.portraitAssetId ? String(form.portraitAssetId) : NONE}
        onChange={(event) => set({ portraitAssetId: event.target.value ? Number(event.target.value) : null })}
        options={[
          { value: NONE, label: COPY.noPortrait },
          ...images.map((asset) => ({ value: String(asset.id), label: asset.name })),
        ]}
      />
      <PresenterAvatarPicker id={id} onPicked={(assetId) => set({ portraitAssetId: assetId })} />
      <p className={styles.muted}>{COPY.portraitHint}</p>
      {form.portraitAssetId && <img className={styles.portrait} alt="" src={assetContentUrl(form.portraitAssetId)} />}
      <div className={styles.row}>
        <Button size="sm" variant="ghost" onClick={() => setMaking(!making)}>
          {making ? COPY.hideMaker : COPY.makePortrait}
        </Button>
      </div>
      {making && <PresenterPortraitMaker onPicked={(assetId) => set({ portraitAssetId: assetId })} />}
      {isCloned &&
        (presenter?.consentAt ? (
          <p className={styles.muted}>{COPY.consentGiven(new Date(presenter.consentAt).toLocaleDateString('es-MX'))}</p>
        ) : (
          <Checkbox label={COPY.consent} checked={consent} onChange={(event) => setConsent(event.target.checked)} />
        ))}
      <div className={styles.row}>
        <Button
          size="sm"
          disabled={!canSave}
          loading={busy}
          onClick={() => onSave({ ...form, ...(needsConsent ? { consentConfirmed: true } : {}) })}
        >
          {presenter ? COPY.save : COPY.create}
        </Button>
      </div>
    </div>
  );
}
