import { ADMIN_APP_ROUTES } from '@/modules/admin/model/admin.panel';
import PanelShellLayout from '@/modules/manager/components/PanelShellLayout';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <PanelShellLayout panelId="admin" appRoutes={ADMIN_APP_ROUTES}>
      {children}
    </PanelShellLayout>
  );
}
