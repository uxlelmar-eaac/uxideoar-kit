import { AUDITOR_APP_ROUTES } from '@/modules/auditor/model/auditor.panel';
import PanelShellLayout from '@/modules/manager/components/PanelShellLayout';

export default function AuditorLayout({ children }: { children: React.ReactNode }) {
  return (
    <PanelShellLayout panelId="auditor" appRoutes={AUDITOR_APP_ROUTES}>
      {children}
    </PanelShellLayout>
  );
}
