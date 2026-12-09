'use client';

import { useQuery } from '@tanstack/react-query';
import { kitApi, motorLocalKeys } from '../api/kitApi';
import {
  Banner,
  Button,
  Card,
  Spinner,
  StatusBadge,
  statusTone,
} from './MotorLocalPrimitives';
import styles from '../styles/MotorLocal.module.css';

export function DoctorTab() {
  const doctorQuery = useQuery({
    queryKey: motorLocalKeys.doctor,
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
      {doctorQuery.isPending ? <Spinner label='Comprobando el equipo…' /> : null}
      {report && !report.ready ? (
        <Banner tone='warning' title='Faltan prerequisitos'>
          Corrige los elementos marcados como Error; el resto son avisos o
          funciones opcionales.
        </Banner>
      ) : null}
      {report && report.ready ? (
        <Banner tone='success' title='Todo listo'>
          El equipo cumple los prerequisitos para correr Uxideoar Kit.
        </Banner>
      ) : null}
      <ul className={styles.list}>
        {(report?.checks ?? []).map(check => (
          <li key={check.id} className={styles.checkRow}>
            <div className={styles.checkHead}>
              <StatusBadge tone={statusTone(check.status)} />
              <strong>{check.label}</strong>
              {!check.required ? (
                <span className={styles.optionalTag}>opcional</span>
              ) : null}
            </div>
            <p className={styles.muted}>{check.detail}</p>
            {check.remediation ? (
              <p className={styles.hint}>Sugerencia: {check.remediation}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}
