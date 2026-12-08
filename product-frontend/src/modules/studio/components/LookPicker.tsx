import { Select } from '@/common/ui';
import styles from '../styles/StudioSettings.module.css';

export const RENDER_LOOKS = [
  { id: 'plano', label: 'Plano' },
  { id: 'barra', label: 'Barra' },
  { id: 'fijo', label: 'Fijo' },
  { id: 'mono', label: 'Mono' },
  { id: 'calido', label: 'Cálido' },
] as const;

export type RenderLookId = (typeof RENDER_LOOKS)[number]['id'];

/** Picks how the picture is treated. Plain is the default and is not sent. */
export default function LookPicker({
  lookId,
  onChange,
}: {
  lookId: RenderLookId;
  onChange: (lookId: RenderLookId) => void;
}) {
  return (
    <div className={styles.musicRow}>
      <Select
        className={styles.musicSelect}
        id="look"
        label="Look"
        onChange={event => onChange(event.target.value as RenderLookId)}
        options={RENDER_LOOKS.map(look => ({ value: look.id, label: look.label }))}
        value={lookId}
      />
    </div>
  );
}
