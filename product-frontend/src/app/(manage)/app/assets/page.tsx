import { getPageMetadata } from '@/common/meta/const/get-metadata';
import AssetLibrary from '@/modules/assets/components/AssetLibrary';

export const metadata = getPageMetadata({
  title: 'Biblioteca',
  description: 'Tus imágenes como fondo de escena.',
});

export default function AppAssetsRoute() {
  return <AssetLibrary />;
}
