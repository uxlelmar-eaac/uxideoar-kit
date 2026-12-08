import { getPageMetadata } from '@/common/meta/const/get-metadata';
import RootDashboardRoute from '@/modules/root/components/routes/RootDashboardRoute';

export const metadata = getPageMetadata({
  title: 'Panel ROOT',
  description: 'Super-administración: usuarios, roles y accesos de la plataforma.',
});

export default RootDashboardRoute;
