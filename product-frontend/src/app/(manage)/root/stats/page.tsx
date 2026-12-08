import { getPageMetadata } from '@/common/meta/const/get-metadata';
import RootStatsRoute from '@/modules/root/components/routes/RootStatsRoute';

export const metadata = getPageMetadata({
  title: 'Estadísticas',
  description: 'Resumen de usuarios registrados en la plataforma.',
});

export default RootStatsRoute;
