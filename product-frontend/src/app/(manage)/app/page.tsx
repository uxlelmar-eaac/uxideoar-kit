import { getPageMetadata } from '@/common/meta/const/get-metadata';
import ClientHome from '@/modules/studio/components/ClientHome';

export const metadata = getPageMetadata({
  title: 'Mi estudio',
  description: 'Tus videos: crea uno nuevo o mira lo último que salió.',
});

export default function AdminHomeRoute() {
  return <ClientHome />;
}
