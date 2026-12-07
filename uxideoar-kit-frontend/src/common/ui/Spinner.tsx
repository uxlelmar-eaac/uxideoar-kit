import styles from './Spinner.module.css';

export type SpinnerSize = 'sm' | 'md' | 'lg';

export function Spinner({
  size = 'md',
  label = 'Cargando…',
}: {
  size?: SpinnerSize;
  label?: string;
}) {
  return (
    <span
      role='status'
      aria-label={label}
      className={[styles.spinner, styles[size]].join(' ')}
    />
  );
}
