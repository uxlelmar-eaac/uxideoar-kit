import styles from './StatusBadge.module.css';

export type StatusTone = 'ok' | 'warning' | 'error' | 'neutral' | 'off';

const LABELS: Record<StatusTone, string> = {
  ok: 'OK',
  warning: 'Aviso',
  error: 'Error',
  neutral: 'Neutro',
  off: 'Apagado',
};

export function Badge({ tone, label }: { tone: StatusTone; label: string }) {
  return (
    <span className={[styles.badge, styles[tone]].join(' ')}>{label}</span>
  );
}

/**
 * Insignia de estado de checks y contenedores: el texto en español va según el
 * tono; el componente jamás traduce valores técnicos.
 */
export function StatusBadge({
  tone,
  label,
}: {
  tone: StatusTone;
  label?: string;
}) {
  return <Badge tone={tone} label={label ?? LABELS[tone]} />;
}

/** Mapea `ok/warning/error/off` de la API al tono del badge. */
export const statusTone = (status: string): StatusTone => {
  switch (status) {
    case 'ok':
      return 'ok';
    case 'warning':
      return 'warning';
    case 'error':
      return 'error';
    default:
      return 'off';
  }
};
