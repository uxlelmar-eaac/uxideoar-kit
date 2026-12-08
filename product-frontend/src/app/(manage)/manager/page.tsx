import { getPageMetadata } from '@/common/meta/const/get-metadata';
import PanelHomePage from '@/modules/manager/components/PanelHomePage';

export const metadata = getPageMetadata({
  title: 'Panel de gestión',
  description: 'Resumen del panel de gestión.',
});

export default function ManagerHomeRoute() {
  return (
    <PanelHomePage
      title="Panel Manager"
      description="Bienvenido. Usa el menú lateral para ir al perfil. Si necesitas el panel de administración general, contacta a un usuario con rol Admin."
    />
  );
}
