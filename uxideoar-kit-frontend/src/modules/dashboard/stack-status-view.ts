import type { StatusTone } from '@/common/ui';

/** Estado general del stack -> tono y texto del badge de Stack. */
export const stackStatusView = (
  status:
    | { running: boolean; backendHealth?: { database?: boolean } | null }
    | undefined,
): { tone: StatusTone; label: string } => {
  if (!status) return { tone: 'off', label: 'Comprobando…' };
  if (!status.running) return { tone: 'neutral', label: 'Detenido' };
  if (status.backendHealth?.database === false) {
    return { tone: 'warning', label: 'Degradado' };
  }
  return { tone: 'ok', label: 'Activo' };
};
