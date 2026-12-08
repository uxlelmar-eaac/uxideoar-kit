import styles from '../styles/StudioPageTitle.module.css';

/**
 * The page's heading for screen readers only: the sidebar already shows where
 * the user is, so the studio screens skip the visible title, subtitle and
 * section stepper. A thin line still signals a long task while `busy`.
 */
export function StudioPageTitle({ title, busy = false }: { title: string; busy?: boolean }) {
  return (
    <>
      <h1 className={styles.visuallyHidden}>{title}</h1>
      {busy && <span className={styles.progress} role="progressbar" aria-label={title} />}
    </>
  );
}
