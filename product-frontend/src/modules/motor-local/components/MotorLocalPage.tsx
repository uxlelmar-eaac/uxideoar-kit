'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/common/ui';
import { BackupsTab } from './BackupsTab';
import { CloudTab } from './CloudTab';
import { DoctorTab } from './DoctorTab';
import { LogsTab } from './LogsTab';
import { ProfilesTab } from './ProfilesTab';
import { SettingsTab } from './SettingsTab';
import { StackTab } from './StackTab';
import styles from '../styles/MotorLocal.module.css';

const TABS = [
  { id: 'stack', label: 'Stack' },
  { id: 'nube', label: 'Nube' },
  { id: 'diagnostico', label: 'Diagnóstico' },
  { id: 'perfiles', label: 'Perfiles' },
  { id: 'registros', label: 'Registros' },
  { id: 'respaldos', label: 'Respaldos' },
  { id: 'ajustes', label: 'Ajustes' },
] as const;

type TabId = (typeof TABS)[number]['id'];

const isTabId = (value: string | null): value is TabId =>
  TABS.some(tab => tab.id === value);

export function MotorLocalPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: TabId = isTabId(rawTab) ? rawTab : 'stack';

  const selectTab = (id: TabId) => {
    router.replace(`/app/motor-local?tab=${id}`, { scroll: false });
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Motor local</h1>
        <p className={styles.subtitle}>
          Control del stack Docker, vínculo con la nube, diagnóstico, perfiles
          de render, registros y respaldos en este equipo.
        </p>
      </header>

      <nav className={styles.tabs} aria-label='Secciones del motor local'>
        {TABS.map(tab => (
          <Button
            key={tab.id}
            size='sm'
            variant={activeTab === tab.id ? 'primary' : 'ghost'}
            onClick={() => selectTab(tab.id)}
            aria-current={activeTab === tab.id ? 'page' : undefined}
          >
            {tab.label}
          </Button>
        ))}
      </nav>

      {activeTab === 'stack' ? <StackTab /> : null}
      {activeTab === 'nube' ? <CloudTab /> : null}
      {activeTab === 'diagnostico' ? <DoctorTab /> : null}
      {activeTab === 'perfiles' ? <ProfilesTab /> : null}
      {activeTab === 'registros' ? <LogsTab /> : null}
      {activeTab === 'respaldos' ? <BackupsTab /> : null}
      {activeTab === 'ajustes' ? <SettingsTab /> : null}
    </div>
  );
}
