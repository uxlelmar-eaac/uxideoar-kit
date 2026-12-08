import { getPageMetadata } from '@/common/meta/const/get-metadata';
import UiCatalog from '@/modules/ui-catalog/components/UiCatalog';

export const metadata = getPageMetadata({
  title: 'Catálogo de UI',
  description: 'Componentes del sistema de diseño y contraste de la paleta.',
});

export default function AppUiCatalogRoute() {
  return <UiCatalog />;
}
