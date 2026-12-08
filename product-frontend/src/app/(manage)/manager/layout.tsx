import PanelShellLayout from '@/modules/manager/components/PanelShellLayout';
import { MANAGER_APP_ROUTES } from '@/modules/manager/model/manager.panel';

export default function ManagerLayout({ children }: { children: React.ReactNode }) {
  return (
    <PanelShellLayout panelId="manager" appRoutes={MANAGER_APP_ROUTES}>
      {children}
    </PanelShellLayout>
  );
}
