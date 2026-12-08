import {
  VIDEO_FORMATS,
  type VideoFormatId,
} from '../lib/videoFormats';
import styles from '../styles/StudioLayout.module.css';

/** Right rail: platform formats (TikTok, YouTube, Facebook…). */
export default function FormatRail({
  formatId,
  onChange,
}: {
  formatId: VideoFormatId;
  onChange: (formatId: VideoFormatId) => void;
}) {
  return (
    <nav aria-label="Formatos" className={styles.rail}>
      <p className={styles.railTitle}>Formatos</p>
      <ul className={styles.railList}>
        {VIDEO_FORMATS.map((format) => {
          const active = format.id === formatId;
          return (
            <li key={format.id}>
              <button
                aria-current={active ? 'true' : undefined}
                className={active ? styles.railItemActive : styles.railItem}
                onClick={() => onChange(format.id)}
                type="button"
              >
                <span aria-hidden className={styles.railIcon}>
                  {format.icon}
                </span>
                <span className={styles.railText}>
                  <span className={styles.railName}>{format.name}</span>
                  <span className={styles.railMeta}>{format.subtitle}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
