'use client';

import { Button, Modal } from '@/common/ui';
import statsStyles from '@/modules/root/styles/UsersList.stats.module.css';
import type { RootDashboardStats } from '../../types/root.types';

interface StatsModalContainerProps {
  stats: RootDashboardStats | null;
  onClose: () => void;
}

export function StatsModalContainer({ stats, onClose }: StatsModalContainerProps) {
  return (
    <Modal
      open
      onClose={onClose}
      title="Estadísticas de plataforma"
      size="sm"
      footer={
        <Button variant="ghost" onClick={onClose}>
          Cerrar
        </Button>
      }
    >
      <div className={statsStyles.statsSection}>
        <h3>Usuarios</h3>
        <div className={statsStyles.statsGrid}>
          <div className={statsStyles.statItem}>
            <span className={statsStyles.statLabel}>Total:</span>
            <span className={statsStyles.statValue}>{stats?.users ?? '-'}</span>
          </div>
        </div>
        {!stats && <p className={statsStyles.statsEmptyMessage}>No hay datos disponibles.</p>}
      </div>
    </Modal>
  );
}
