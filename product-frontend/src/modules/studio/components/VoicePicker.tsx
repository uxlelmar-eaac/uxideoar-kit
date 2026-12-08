import { Checkbox, Select } from '@/common/ui';
import type { NarrationVoiceId } from '@/modules/voices/lib/narrationCatalog';
import { useNarrationVoices } from '@/modules/voices/hooks/useNarrationVoices';
import styles from '../styles/StudioSettings.module.css';

export { NARRATION_VOICES, type NarrationVoiceId } from '@/modules/voices/lib/narrationCatalog';

/**
 * Turns narration on, picks a catalog or library voice, or uses an uploaded audio. Cloned
 * library voices live in the Voz select; Narración propia lists recorded or uploaded audios.
 */
export default function VoicePicker({
  enabled,
  voiceId,
  audioOptions,
  narrationAssetId,
  onEnabledChange,
  onVoiceChange,
  onNarrationChange,
}: {
  enabled: boolean;
  voiceId: NarrationVoiceId;
  audioOptions: ReadonlyArray<{ id: number; name: string }>;
  narrationAssetId: number | null;
  onEnabledChange: (enabled: boolean) => void;
  onVoiceChange: (voiceId: NarrationVoiceId) => void;
  onNarrationChange: (assetId: number | null) => void;
}) {
  const uploaded = narrationAssetId !== null;
  const voices = useNarrationVoices(voiceId);
  return (
    <div className={styles.musicRow}>
      <Checkbox
        checked={enabled}
        id="voice"
        label="Narrar con voz"
        onChange={event => onEnabledChange(event.target.checked)}
      />
      <Select
        className={styles.musicSelect}
        disabled={!enabled || uploaded}
        hideLabel
        label="Voz"
        onChange={event => onVoiceChange(event.target.value)}
        options={voices.options}
        value={voiceId}
      />
      <Select
        className={styles.musicSelect}
        disabled={!enabled}
        hideLabel
        label="Narración propia"
        onChange={event =>
          onNarrationChange(event.target.value === '' ? null : Number(event.target.value))
        }
        options={audioOptions.map(asset => ({ value: String(asset.id), label: asset.name }))}
        placeholder="Sin audio propio: narra la voz elegida"
        value={narrationAssetId?.toString() ?? ''}
      />
    </div>
  );
}
