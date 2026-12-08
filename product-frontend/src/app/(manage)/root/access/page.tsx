import { getPageMetadata } from '@/common/meta/const/get-metadata';
import AccessPanel from '@/modules/access/components/AccessPanel';

export const metadata = getPageMetadata({
  title: 'Permisos por módulo',
  description: 'Decide qué módulos puede usar cada usuario.',
});

export default function AccessRoute() {
  return <AccessPanel />;
}
