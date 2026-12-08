'use client';

import { Button, Checkbox, Select } from '@/common/ui';
import { useNarrationVoices } from '@/modules/voices/hooks/useNarrationVoices';
import type { BrandKitInput, CaptionFont } from '../api/videos.api';
import { CAPTION_FONT_LABEL } from '../lib/videoLabels';
import { KitSubtitleStyleField } from '@/modules/subtitles/components/KitSubtitleStyleField';
import styles from '../styles/VideoWorkspace.module.css';

const NONE = '';
/** Saved kits only: the subtitle style has its own endpoint. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const COPY = {
  primary: 'Color principal',
  accent: 'Color de acento',
  colorHint: 'El principal pinta la caja del título en la portada; el acento resalta la palabra que suena en los subtítulos.',
  clear: 'Sin color',
  font: 'Fuente de los subtítulos',
  noFont: 'La del video',
  voice: 'Voz por defecto',
  noVoice: 'La que elija cada video',
  isDefault: 'Usar en todos mis videos',
  isDefaultHint: 'El estudio y la exportación para redes aplican este kit sin que lo elijas.',
};

function ColorField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
}) {
  return (
    <div className={styles.colorField}>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="color" value={value ?? '#000000'} onChange={(event) => onChange(event.target.value)} />
      <span className={styles.muted}>{value ?? COPY.clear}</span>
      {value && (
        <Button size="sm" variant="link" onClick={() => onChange(null)}>
          {COPY.clear}
        </Button>
      )}
    </div>
  );
}

/** Colours, caption font, default voice and «use everywhere» of one brand kit. */
export default function BrandKitStyleFields({
  kitId,
  form,
  set,
}: {
  kitId: string;
  form: BrandKitInput;
  set: (patch: BrandKitInput) => void;
}) {
  const voices = useNarrationVoices(form.defaultVoiceId);
  return (
    <div className={styles.fields}>
      <ColorField
        id={`kit-primary-${kitId}`}
        label={COPY.primary}
        value={form.primaryColor}
        onChange={(primaryColor) => set({ primaryColor })}
      />
      <ColorField
        id={`kit-accent-${kitId}`}
        label={COPY.accent}
        value={form.accentColor}
        onChange={(accentColor) => set({ accentColor })}
      />
      <p className={styles.muted}>{COPY.colorHint}</p>
      <Select
        id={`kit-font-${kitId}`}
        label={COPY.font}
        value={form.fontFamily ?? NONE}
        onChange={(event) => set({ fontFamily: (event.target.value || null) as CaptionFont | null })}
        options={[
          { value: NONE, label: COPY.noFont },
          ...(Object.keys(CAPTION_FONT_LABEL) as CaptionFont[]).map((font) => ({
            value: font,
            label: CAPTION_FONT_LABEL[font],
          })),
        ]}
      />
      {UUID.test(kitId) && <KitSubtitleStyleField kitId={kitId} />}
      <Select
        id={`kit-voice-${kitId}`}
        label={COPY.voice}
        value={form.defaultVoiceId ?? NONE}
        onChange={(event) => set({ defaultVoiceId: event.target.value || null })}
        options={[
          { value: NONE, label: COPY.noVoice },
          ...voices.options,
        ]}
      />
      <Checkbox
        label={COPY.isDefault}
        description={COPY.isDefaultHint}
        checked={Boolean(form.isDefault)}
        onChange={(event) => set({ isDefault: event.target.checked })}
      />
    </div>
  );
}
