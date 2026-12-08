import { Select } from '@/common/ui';
import styles from '../styles/StudioSettings.module.css';

/** Picks a library track, or explains where to upload one. */
export default function MusicPicker({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<{ id: number; name: string }>;
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  return (
    <div className={styles.musicRow}>
      {options.length > 0 ? (
        <Select
          className={styles.musicSelect}
          id="music"
          label="Música de fondo"
          onChange={event =>
            onChange(event.target.value === '' ? null : Number(event.target.value))
          }
          options={options.map(asset => ({ value: String(asset.id), label: asset.name }))}
          placeholder="Sin música"
          value={value?.toString() ?? ''}
        />
      ) : (
        <span className={styles.musicEmpty}>
          Todavía no hay canciones.{' '}
          <a className={styles.musicLink} href="/app/assets">
            Sube una en Biblioteca
          </a>
        </span>
      )}
    </div>
  );
}
