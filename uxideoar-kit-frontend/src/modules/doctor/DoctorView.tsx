'use client';

import { useQuery } from '@tanstack/react-query';
import { kitApi, queryKeys } from '@/common/api/query-keys';
import {
  Banner,
  Button,
  Card,
  Spinner,
  StatusBadge,
  statusTone,
} from '@/common/ui';
import styles from './DoctorView.module.css';

/**
 * Diagnóstico del equipo: checks con estado, detalle técnico y acción
 * sugerida. "Volver a comprobar" fuerza el refetch.
 */
export function DoctorView() {
  const doctorQuery = useQuery({
    queryKey: queryKeys.doctor,
    queryFn: kitApi.doctor,
    refetchInterval: 30_000,
  });
  const report = doctorQuery.data;

  return (
    <Card
      title='Diagnóstico del equipo'
      actions={
        <Button
          variant='secondary'
          onClick={() => void doctorQuery.refetch()}
          loading={doctorQuery.isFetching}
        >
          Volver a comprobar
        </Button>
      }
    >
      {doctorQuery.isPending && <Spinner label='Comprobando el equipo…' />}
      {report && !report.ready && (
        <Banner tone='warning' title='Faltan prerequisitos'>
          Corrige los elementos marcados como Error; el resto son avisos o
          funciones opcionales.
        </Banner>
      )}
      {report && report.ready && (
        <Banner tone='success' title='Todo listo'>
          El equipo cumple los prerequisitos para correr Uxideoar Kit.
        </Banner>
      )}
      <ul className={styles.checkList}>
        {(report?.checks ?? []).map(check => (
          <li key={check.id} className={styles.checkRow}>
            <div className={styles.checkHead}>
              <StatusBadge tone={statusTone(check.status)} />
              <strong>{check.label}</strong>
              {!check.required && (
                <span className={styles.optional}>opcional</span>
              )}
            </div>
            <p className={styles.checkDetail}>{check.detail}</p>
            {check.remediation && (
              <p className={styles.checkRemediation}>
                Sugerencia: {check.remediation}
              </p>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
